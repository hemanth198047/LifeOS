package app.lifeos.time;

import app.lifeos.calendar.EventService;
import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.workspace.WorkspaceService;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Time tracking: one running timer per user, manual entries, categories, overlap detection (warn only), reports, CSV export. Nothing is tracked automatically. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/time")
public class TimeController {
    static final List<String> COLS = List.of("task_id:uuid", "project_id:uuid", "category_id:uuid", "note:text", "billable:boolean", "started_at:timestamptz", "ended_at:timestamptz");
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final EventService events;
    public TimeController(JdbcClient jdbc, WorkspaceService workspaces, EventService events) { this.jdbc = jdbc; this.workspaces = workspaces; this.events = events; }

    private static final String SEL = """
        select e.id, e.task_id, t.title task_title, e.project_id, p.name project_name, e.category_id, c.name category_name, c.color category_color, e.note, e.billable, e.started_at, e.ended_at, e.source,
               (extract(epoch from (coalesce(e.ended_at, now()) - e.started_at)) / 60)::int minutes
        from time_entries e left join tasks t on t.id = e.task_id left join projects p on p.id = e.project_id left join time_categories c on c.id = e.category_id\s""";

    // ---- categories ----
    @GetMapping("/categories") List<Map<String, Object>> cats(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        workspaces.requireRole(ws, uid(j), "viewer"); return Crud.rows(jdbc.sql("select id, name, color, productive, billable_default, weekly_budget_minutes from time_categories where workspace_id = ? order by name").param(ws).query().listOfRows()); }
    @PostMapping("/categories") Map<String, Object> addCat(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); return Map.of("id", Crud.insert(jdbc, "time_categories", Map.of("workspace_id", ws), List.of("name:text", "color:text", "productive:boolean", "billable_default:boolean", "weekly_budget_minutes:int"), b, "name")); }
    @PatchMapping("/categories/{id}") void patchCat(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); Crud.update(jdbc, "time_categories", "id = :id and workspace_id = :ws", Map.of("id", id, "ws", ws), List.of("name:text", "color:text", "productive:boolean", "billable_default:boolean", "weekly_budget_minutes:int"), b, null); }
    @DeleteMapping("/categories/{id}") void delCat(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "member"); jdbc.sql("delete from time_categories where id = ? and workspace_id = ?").param(id).param(ws).update(); }

    // ---- timer ----
    @GetMapping("/running") Map<String, Object> running(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        return Crud.rows(jdbc.sql(SEL + "where e.user_id = ? and e.workspace_id = ? and e.ended_at is null").param(u).param(ws).query().listOfRows()).stream().findFirst().orElse(Map.of()); }

    @PostMapping("/start")
    @Transactional
    Map<String, Object> start(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); refs(ws, b);
        stopRunning(u, null);   // starting a new timer stops the previous one at this moment
        Map<String, Object> body = new HashMap<>(b);
        if (body.get("billable") == null && body.get("categoryId") != null)
            body.put("billable", jdbc.sql("select billable_default from time_categories where id = cast(? as uuid)").param(body.get("categoryId").toString()).query(Boolean.class).optional().orElse(false));
        UUID id = jdbc.sql("insert into time_entries(workspace_id, user_id, started_at, source) values (?,?,now(),'timer') returning id").param(ws).param(u).query(UUID.class).single();
        if (body.keySet().stream().anyMatch(k -> !k.equals("startedAt") && !k.equals("endedAt")))
        Crud.update(jdbc, "time_entries", "id = :id", Map.of("id", id), COLS.stream().filter(c -> !c.startsWith("started_at") && !c.startsWith("ended_at")).toList(), body, null);
        return Map.of("id", id);
    }

    /** Stop the running timer. endAt lets the user discard idle time (must be after the start and not in the future). */
    @PostMapping("/stop")
    @Transactional
    Map<String, Object> stop(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody(required = false) Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        Instant end = b != null && b.get("endAt") != null ? Instant.parse(b.get("endAt").toString()) : null;
        Integer m = stopRunning(u, end);
        if (m == null) throw ApiException.conflict("No timer is running");
        return Map.of("minutes", m);
    }

    private Integer stopRunning(UUID u, Instant requestedEnd) {
        var r = jdbc.sql("select id, started_at, task_id from time_entries where user_id = ? and ended_at is null").param(u).query().listOfRows().stream().findFirst().orElse(null);
        if (r == null) return null;
        Instant start = ((java.sql.Timestamp) r.get("started_at")).toInstant(), now = Instant.now(), end = requestedEnd == null || !requestedEnd.isAfter(start) || requestedEnd.isAfter(now) ? now : requestedEnd;
        if (!end.isAfter(start)) end = start.plusSeconds(1);
        jdbc.sql("update time_entries set ended_at = ? where id = ?").param(java.sql.Timestamp.from(end)).param(r.get("id")).update();
        syncActual((UUID) r.get("task_id"));
        return (int) Duration.between(start, end).toMinutes();
    }

    // ---- entries ----
    @GetMapping("/entries") List<Map<String, Object>> entries(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam Instant from, @RequestParam Instant to) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        return Crud.rows(jdbc.sql(SEL + "where e.user_id = ? and e.workspace_id = ? and e.started_at >= ? and e.started_at < ? order by e.started_at desc limit 1000").param(u).param(ws).param(java.sql.Timestamp.from(from)).param(java.sql.Timestamp.from(to)).query().listOfRows()); }

    @PostMapping("/entries")
    @Transactional
    Map<String, Object> add(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); refs(ws, b);
        Instant s = Instant.parse(String.valueOf(b.get("startedAt"))), e = Instant.parse(String.valueOf(b.get("endedAt")));
        if (!e.isAfter(s) || Duration.between(s, e).toHours() > 24) throw new ApiException(HttpStatus.BAD_REQUEST, "End must be after start and within 24 hours");
        if (e.isAfter(Instant.now().plusSeconds(60))) throw new ApiException(HttpStatus.BAD_REQUEST, "Entries cannot be in the future");
        UUID id = Crud.insert(jdbc, "time_entries", Map.of("workspace_id", ws, "user_id", u), COLS, b, "startedAt", "endedAt");
        syncActual(b.get("taskId") == null ? null : UUID.fromString(b.get("taskId").toString()));
        return Map.of("id", id, "overlaps", overlaps(u, s, e, id));
    }

    @PatchMapping("/entries/{id}")
    @Transactional
    Map<String, Object> patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); refs(ws, b);
        var old = jdbc.sql("select task_id from time_entries where id = ? and user_id = ? and workspace_id = ?").param(id).param(u).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Entry"));
        Crud.update(jdbc, "time_entries", "id = :id and user_id = :u", Map.of("id", id, "u", u), COLS, b, null);
        syncActual((UUID) old.get("task_id")); if (b.get("taskId") != null) syncActual(UUID.fromString(b.get("taskId").toString()));
        var r = jdbc.sql("select started_at, ended_at from time_entries where id = ?").param(id).query().listOfRows().get(0);
        return Map.of("overlaps", r.get("ended_at") == null ? List.of() : overlaps(u, ((java.sql.Timestamp) r.get("started_at")).toInstant(), ((java.sql.Timestamp) r.get("ended_at")).toInstant(), id));
    }

    @DeleteMapping("/entries/{id}")
    @Transactional
    void del(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var t = jdbc.sql("delete from time_entries where id = ? and user_id = ? and workspace_id = ? returning task_id").param(id).param(u).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Entry"));
        syncActual((UUID) t.get("task_id"));
    }

    // ---- reports ----
    @GetMapping("/report")
    Map<String, Object> report(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam Instant from, @RequestParam Instant to, @RequestParam(required = false) String tz) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        String zone; try { zone = ZoneId.of(tz == null ? "UTC" : tz).getId(); } catch (Exception e) { zone = "UTC"; }
        var f = java.sql.Timestamp.from(from); var t = java.sql.Timestamp.from(to);
        String base = " from time_entries e left join time_categories c on c.id = e.category_id left join projects p on p.id = e.project_id where e.user_id = ? and e.workspace_id = ? and e.ended_at is not null and e.started_at >= ? and e.started_at < ? ";
        String mins = "(extract(epoch from (e.ended_at - e.started_at)) / 60)";
        var byCat = Crud.rows(jdbc.sql("select coalesce(c.name,'Uncategorised') name, c.color, c.productive, round(sum(" + mins + "))::int minutes" + base + "group by 1,2,3 order by 4 desc").param(u).param(ws).param(f).param(t).query().listOfRows());
        var byProject = Crud.rows(jdbc.sql("select coalesce(p.name,'No project') name, round(sum(" + mins + "))::int minutes" + base + "group by 1 order by 2 desc").param(u).param(ws).param(f).param(t).query().listOfRows());
        var bySource = Crud.rows(jdbc.sql("select e.source name, round(sum(" + mins + "))::int minutes" + base + "group by 1 order by 2 desc").param(u).param(ws).param(f).param(t).query().listOfRows());
        var byDay = Crud.rows(jdbc.sql("select (e.started_at at time zone '" + zone + "')::date as day, round(sum(" + mins + "))::int minutes, round(sum(" + mins + ") filter (where e.billable))::int billable_minutes" + base + "group by 1 order by 1").param(u).param(ws).param(f).param(t).query().listOfRows());
        var sheet = Crud.rows(jdbc.sql("select (e.started_at at time zone '" + zone + "')::date as day, coalesce(p.name, c.name, 'Unassigned') label, round(sum(" + mins + "))::int minutes" + base + "group by 1,2 order by 2,1").param(u).param(ws).param(f).param(t).query().listOfRows());
        var est = Crud.rows(jdbc.sql("""
            select tk.id, tk.title, tk.estimate_minutes, round(sum(""" + mins + """
            ))::int actual_minutes from time_entries e join tasks tk on tk.id = e.task_id where e.user_id = ? and e.workspace_id = ? and e.ended_at is not null and e.started_at >= ? and e.started_at < ? and tk.estimate_minutes is not null
            group by tk.id, tk.title, tk.estimate_minutes order by 4 desc limit 20""").param(u).param(ws).param(f).param(t).query().listOfRows());
        int total = byCat.stream().mapToInt(r -> ((Number) r.get("minutes")).intValue()).sum();
        int productive = sum(byCat, Boolean.TRUE), unproductive = sum(byCat, Boolean.FALSE), neutral = total - productive - unproductive;
        long billable = byDay.stream().mapToLong(r -> r.get("billableMinutes") == null ? 0 : ((Number) r.get("billableMinutes")).longValue()).sum();
        long focus = bySource.stream().filter(r -> "focus".equals(r.get("name"))).mapToLong(r -> ((Number) r.get("minutes")).longValue()).sum();
        long meeting = 0;
        if (Duration.between(from, to).toDays() <= 92) for (var o : events.expand(ws, from, to)) if (Boolean.TRUE.equals(o.get("busy")) && !Boolean.TRUE.equals(o.get("allDay"))) meeting += Duration.between(Instant.parse((String) o.get("start")), Instant.parse((String) o.get("end"))).toMinutes();
        var budgets = Crud.rows(jdbc.sql("select name, weekly_budget_minutes from time_categories where workspace_id = ? and weekly_budget_minutes is not null").param(ws).query().listOfRows());
        double weeks = Math.max(1.0 / 7, Duration.between(from, to).toHours() / 168.0);
        for (var bgt : budgets) { int actual = byCat.stream().filter(r -> bgt.get("name").equals(r.get("name"))).mapToInt(r -> ((Number) r.get("minutes")).intValue()).sum();
            bgt.put("actualMinutes", actual); bgt.put("budgetMinutes", (int) Math.round(((Number) bgt.get("weeklyBudgetMinutes")).intValue() * weeks)); }
        var leakage = byCat.stream().filter(r -> Boolean.FALSE.equals(r.get("productive"))).toList();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalMinutes", total); m.put("billableMinutes", billable); m.put("productiveMinutes", productive); m.put("unproductiveMinutes", unproductive); m.put("neutralMinutes", neutral);
        m.put("focusMinutes", focus); m.put("calendarBusyMinutes", meeting); m.put("byCategory", byCat); m.put("byProject", byProject); m.put("bySource", bySource); m.put("byDay", byDay);
        m.put("timesheet", sheet); m.put("estimateVsActual", est); m.put("budgets", budgets); m.put("leakage", leakage);
        return m;
    }
    private static int sum(List<Map<String, Object>> rows, Boolean prod) { return rows.stream().filter(r -> prod.equals(r.get("productive"))).mapToInt(r -> ((Number) r.get("minutes")).intValue()).sum(); }

    @GetMapping(value = "/export.csv", produces = "text/csv")
    ResponseEntity<String> csv(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam Instant from, @RequestParam Instant to) {
        var rows = entries(j, ws, from, to);
        StringBuilder sb = new StringBuilder("started_at,ended_at,minutes,project,category,task,billable,source,note\r\n");
        for (var r : rows) { if (r.get("endedAt") == null) continue;
            sb.append(String.join(",", cell(r.get("startedAt")), cell(r.get("endedAt")), cell(r.get("minutes")), cell(r.get("projectName")), cell(r.get("categoryName")), cell(r.get("taskTitle")), cell(r.get("billable")), cell(r.get("source")), cell(r.get("note")))).append("\r\n"); }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=time-report.csv").body(sb.toString());
    }
    /** CSV cell with quoting and spreadsheet-formula neutralisation. */
    static String cell(Object o) {
        if (o == null) return "";
        String s = o.toString();
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) s = "'" + s;
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }

    private List<Map<String, Object>> overlaps(UUID u, Instant s, Instant e, UUID exclude) {
        return Crud.rows(jdbc.sql("select id, started_at, ended_at, note from time_entries where user_id = ? and id <> ? and ended_at is not null and started_at < ? and ended_at > ? order by started_at limit 10")
            .param(u).param(exclude).param(java.sql.Timestamp.from(e)).param(java.sql.Timestamp.from(s)).query().listOfRows());
    }
    /** Keep a task's actual minutes equal to the sum of its finished time entries. */
    private void syncActual(UUID task) {
        if (task == null) return;
        jdbc.sql("update tasks set actual_minutes = coalesce((select round(sum(extract(epoch from (ended_at - started_at)) / 60))::int from time_entries where task_id = ? and ended_at is not null), 0) where id = ?").param(task).param(task).update();
    }
    private void refs(UUID ws, Map<String, Object> b) {
        for (var p : new String[][]{{"taskId", "tasks"}, {"projectId", "projects"}, {"categoryId", "time_categories"}}) {
            Object v = b.get(p[0]); if (v == null || v.toString().isBlank()) continue;
            if (jdbc.sql("select count(*) from " + p[1] + " where id = cast(? as uuid) and workspace_id = ?").param(v.toString()).param(ws).query(Long.class).single() == 0) throw ApiException.notFound(p[0].replace("Id", ""));
        }
    }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
