package app.lifeos.habit;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.habit.HabitStats.*;
import app.lifeos.workspace.WorkspaceService;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Habits are personal (per user) within a workspace. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/habits")
public class HabitController {
    static final List<String> COLS = List.of("name:text", "description:text", "direction:text", "measure:text", "unit:text", "target:numeric", "period:text", "times_per_period:int",
        "schedule_days:text", "grp:text", "stack_after_id:uuid", "reminder_time:time", "difficulty:smallint", "notes:text", "life_area_id:uuid");
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final app.lifeos.common.UserZone zones;
    public HabitController(JdbcClient jdbc, WorkspaceService workspaces, app.lifeos.common.UserZone zones) { this.jdbc = jdbc; this.workspaces = workspaces; this.zones = zones; }

    private ZoneId zone(UUID u) { return zones.of(u); }
    private LocalDate today(UUID u, String date) { return date != null ? LocalDate.parse(date) : LocalDate.now(zone(u)); }

    private Def def(Map<String, Object> h) { return def(h, Map.of()); }
    /** Streaks start at the habit's creation day or its earliest log, whichever is earlier (so backfilled history counts). */
    private Def def(Map<String, Object> h, Map<LocalDate, BigDecimal> logs) {
        String sd = (String) h.get("schedule_days");
        Set<DayOfWeek> days = sd == null || sd.isBlank() ? null : Arrays.stream(sd.split(",")).map(s -> Arrays.stream(DayOfWeek.values()).filter(d -> d.name().startsWith(s.trim())).findFirst().orElseThrow()).collect(Collectors.toSet());
        return new Def((String) h.get("direction"), (BigDecimal) h.get("target"), (String) h.get("period"), ((Number) h.get("times_per_period")).intValue(), days,
            start(h, logs), ((Number) h.get("difficulty")).intValue());
    }
    private LocalDate start(Map<String, Object> h, Map<LocalDate, BigDecimal> logs) {
        LocalDate c = ((java.sql.Timestamp) h.get("created_at")).toInstant().atZone(ZoneOffset.UTC).toLocalDate();
        return logs.keySet().stream().min(Comparator.naturalOrder()).filter(d -> d.isBefore(c)).orElse(c);
    }
    private List<Range> pauses(UUID u, UUID habit) {
        return jdbc.sql("select from_date, to_date from habit_pauses where user_id = ? and (habit_id is null or habit_id = ?)").param(u).param(habit).query().listOfRows().stream()
            .map(r -> new Range(((java.sql.Date) r.get("from_date")).toLocalDate(), ((java.sql.Date) r.get("to_date")).toLocalDate())).toList();
    }
    private Map<LocalDate, BigDecimal> logs(UUID habit, LocalDate from) {
        Map<LocalDate, BigDecimal> m = new HashMap<>();
        jdbc.sql("select log_date, value from habit_logs where habit_id = ? and log_date >= ?").param(habit).param(from).query().listOfRows().forEach(r -> m.put(((java.sql.Date) r.get("log_date")).toLocalDate(), (BigDecimal) r.get("value")));
        return m;
    }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) String date, @RequestParam(defaultValue = "false") boolean archived) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate today = today(u, date);
        var raw = jdbc.sql("select * from habits where workspace_id = ? and user_id = ? and (archived_at is not null) = ? order by grp nulls last, created_at").param(ws).param(u).param(archived).query().listOfRows();
        List<Map<String, Object>> out = new ArrayList<>();
        for (var h : raw) {
            UUID id = (UUID) h.get("id");
            var lg = logs(id, today.minusYears(2)); var st = HabitStats.compute(def(h, lg), lg, pauses(u, id), today);
            var m = new LinkedHashMap<>(Crud.rows(List.of(h)).get(0));
            m.remove("userId"); m.put("todayValue", lg.get(today)); m.put("todayMet", HabitStats.met(def(h, lg), lg.get(today))); m.put("stats", st);
            m.put("pausedToday", pauses(u, id).stream().anyMatch(r -> r.from().compareTo(today) <= 0 && r.to().compareTo(today) >= 0));
            out.add(m);
        }
        return out;
    }

    @PostMapping Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); stackCheck(ws, u, null, b);
        return Map.of("id", Crud.insert(jdbc, "habits", Map.of("workspace_id", ws, "user_id", u), COLS, b, "name")); }
    @PatchMapping("/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); stackCheck(ws, u, id, b);
        if (Crud.update(jdbc, "habits", "id = :id and workspace_id = :ws and user_id = :u", Map.of("id", id, "ws", ws, "u", u), COLS, b, null) == 0) throw ApiException.notFound("Habit"); }
    @PostMapping("/{id}/archive") void archive(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam(defaultValue = "true") boolean on) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        if (jdbc.sql("update habits set archived_at = case when ? then now() else null end where id = ? and workspace_id = ? and user_id = ?").param(on).param(id).param(ws).param(u).update() == 0) throw ApiException.notFound("Habit"); }
    @DeleteMapping("/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        if (jdbc.sql("delete from habits where id = ? and workspace_id = ? and user_id = ?").param(id).param(ws).param(u).update() == 0) throw ApiException.notFound("Habit"); }

    /** Set the day's value (idempotent upsert). Binary habits send value 1 (or omit). */
    @PutMapping("/{id}/log")
    Map<String, Object> log(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, u, id);
        LocalDate d = b.get("date") == null ? today(u, null) : LocalDate.parse(b.get("date").toString());
        if (d.isAfter(LocalDate.now(zone(u)).plusDays(1))) throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "Cannot log future days");
        String v = b.get("value") == null ? "1" : b.get("value").toString();
        if (new BigDecimal(v).signum() < 0) throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "value must be 0 or more");
        jdbc.sql("insert into habit_logs(habit_id, log_date, value, note) values (?,?,cast(? as numeric),?) on conflict (habit_id, log_date) do update set value = excluded.value, note = coalesce(excluded.note, habit_logs.note)").param(id).param(d).param(v).param(b.get("note")).update();
        return one(ws, u, id, d);
    }
    @DeleteMapping("/{id}/log") Map<String, Object> unlog(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam String date) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, u, id);
        jdbc.sql("delete from habit_logs where habit_id = ? and log_date = ?").param(id).param(LocalDate.parse(date)).update(); return one(ws, u, id, LocalDate.parse(date)); }
    private Map<String, Object> one(UUID ws, UUID u, UUID id, LocalDate d) { return list(null, ws, d.toString(), false, u).stream().filter(h -> id.equals(h.get("id"))).findFirst().orElseThrow(); }
    private List<Map<String, Object>> list(Jwt unused, UUID ws, String date, boolean archived, UUID u) {
        // same as list() but with an explicit user (used after writes)
        var raw = jdbc.sql("select * from habits where workspace_id = ? and user_id = ? order by created_at").param(ws).param(u).query().listOfRows();
        LocalDate today = today(u, date); List<Map<String, Object>> out = new ArrayList<>();
        for (var h : raw) { UUID id = (UUID) h.get("id"); var lg = logs(id, today.minusYears(2)); var m = new LinkedHashMap<>(Crud.rows(List.of(h)).get(0)); m.remove("userId");
            m.put("todayValue", lg.get(today)); m.put("todayMet", HabitStats.met(def(h, lg), lg.get(today))); m.put("stats", HabitStats.compute(def(h, lg), lg, pauses(u, id), today)); out.add(m); }
        return out;
    }

    /** Heatmap/trend data: daily values for the last N days. */
    @GetMapping("/{id}/history")
    Map<String, Object> history(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam(defaultValue = "180") int days) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); own(ws, u, id);
        LocalDate today = LocalDate.now(zone(u)); int n = Math.max(7, Math.min(730, days));
        var h = jdbc.sql("select * from habits where id = ?").param(id).query().listOfRows().get(0); var d = def(h); var lg = logs(id, today.minusDays(n));
        var out = new ArrayList<Map<String, Object>>();
        for (LocalDate x = today.minusDays(n - 1); !x.isAfter(today); x = x.plusDays(1)) out.add(Map.of("date", x.toString(), "value", lg.getOrDefault(x, BigDecimal.ZERO), "met", HabitStats.met(d, lg.get(x))));
        return Map.of("days", out, "notes", Crud.rows(jdbc.sql("select log_date, note from habit_logs where habit_id = ? and note is not null order by log_date desc limit 50").param(id).query().listOfRows()));
    }

    /** Which habits tend to be completed on the same days (association only, never causation). */
    @GetMapping("/correlations")
    List<Map<String, Object>> correlations(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate to = LocalDate.now(zone(u)), from = to.minusDays(89);
        var hs = jdbc.sql("select * from habits where workspace_id = ? and user_id = ? and archived_at is null and period = 'day'").param(ws).param(u).query().listOfRows();
        Map<UUID, Set<LocalDate>> mets = new HashMap<>();
        for (var h : hs) { var d = def(h); var s = new HashSet<LocalDate>(); logs((UUID) h.get("id"), from).forEach((k, v) -> { if (HabitStats.met(d, v)) s.add(k); }); mets.put((UUID) h.get("id"), s); }
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < hs.size(); i++) for (int k = i + 1; k < hs.size(); k++) {
            Double p = HabitStats.phi(mets.get(hs.get(i).get("id")), mets.get(hs.get(k).get("id")), from, to);
            if (p != null && Math.abs(p) >= 0.3) out.add(Map.of("a", hs.get(i).get("name"), "b", hs.get(k).get("name"), "strength", Math.round(p * 100) / 100.0,
                "text", p > 0 ? "You tend to do these on the same days." : "These tend to fall on different days."));
        }
        out.sort(Comparator.comparingDouble(m -> -Math.abs((Double) m.get("strength"))));
        return out;
    }

    // ---- rest days / planned exceptions / vacation ----
    @GetMapping("/pauses") List<Map<String, Object>> pausesList(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); return Crud.rows(jdbc.sql("select id, habit_id, from_date, to_date, reason from habit_pauses where user_id = ? order by from_date desc").param(u).query().listOfRows()); }
    @PostMapping("/pauses") Map<String, Object> addPause(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        if (b.get("habitId") != null) own(ws, u, UUID.fromString(b.get("habitId").toString()));
        return Map.of("id", Crud.insert(jdbc, "habit_pauses", Map.of("user_id", u), List.of("habit_id:uuid", "from_date:date", "to_date:date", "reason:text"), b, "fromDate", "toDate")); }
    @DeleteMapping("/pauses/{pid}") void delPause(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID pid) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); jdbc.sql("delete from habit_pauses where id = ? and user_id = ?").param(pid).param(u).update(); }

    private void stackCheck(UUID ws, UUID u, UUID self, Map<String, Object> b) {
        Object s = b.get("stackAfterId"); if (s == null || s.toString().isBlank()) return; UUID after = UUID.fromString(s.toString()); own(ws, u, after);
        if (self != null && (self.equals(after) || jdbc.sql("""
            with recursive up(id) as (select stack_after_id from habits where id = ? union select h.stack_after_id from habits h join up on h.id = up.id where h.stack_after_id is not null)
            select exists(select 1 from up where id = ?)""").param(after).param(self).query(Boolean.class).single())) throw ApiException.conflict("Habit stacking cannot form a loop");
    }
    private void own(UUID ws, UUID u, UUID id) { if (jdbc.sql("select count(*) from habits where id = ? and workspace_id = ? and user_id = ?").param(id).param(ws).param(u).query(Long.class).single() == 0) throw ApiException.notFound("Habit"); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
