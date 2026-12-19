package app.lifeos.routine;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Routines: ordered steps (timers, optional/conditional steps, checklists, linked habits) executed in a guided run whose history is recorded. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/routines")
public class RoutineController {
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final app.lifeos.common.UserZone zones;
    public RoutineController(JdbcClient jdbc, WorkspaceService workspaces, app.lifeos.common.UserZone zones) { this.jdbc = jdbc; this.workspaces = workspaces; this.zones = zones; }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> steps(UUID routine) {
        var rows = Crud.rows(jdbc.sql("select id, title, minutes, optional, condition_days, habit_id, checklist, sort_order from routine_steps where routine_id = ? order by sort_order").param(routine).query().listOfRows());
        for (var r : rows) { Object c = r.get("checklist"); r.put("checklist", c instanceof java.sql.Array a ? safe(a) : List.of()); }
        return rows;
    }
    private static List<String> safe(java.sql.Array a) { try { return Arrays.asList((String[]) a.getArray()); } catch (Exception e) { return List.of(); } }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        var rs = Crud.rows(jdbc.sql("""
            select r.id, r.name, r.kind, r.description, r.reminder_time, r.days,
              (select count(*) from routine_steps s where s.routine_id = r.id) step_count,
              (select coalesce(sum(minutes),0) from routine_steps s where s.routine_id = r.id) total_minutes,
              (select max(run_date) from routine_runs x where x.routine_id = r.id and x.finished_at is not null) last_run,
              (select count(*) from routine_runs x where x.routine_id = r.id and x.finished_at is not null and x.run_date > current_date - 30) runs_30d
            from routines r where r.workspace_id = ? and r.user_id = ? and r.archived_at is null order by r.created_at""").param(ws).param(u).query().listOfRows());
        return rs;
    }

    @GetMapping("/{id}")
    Map<String, Object> get(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        var r = Crud.rows(jdbc.sql("select id, name, kind, description, reminder_time, days from routines where id = ? and workspace_id = ? and user_id = ?").param(id).param(ws).param(u).query().listOfRows()).stream().findFirst().orElseThrow(() -> ApiException.notFound("Routine"));
        var m = new LinkedHashMap<>(r); m.put("steps", steps(id));
        m.put("history", Crud.rows(jdbc.sql("select id, run_date, started_at, finished_at, steps_done, steps_total from routine_runs where routine_id = ? order by started_at desc limit 30").param(id).query().listOfRows()));
        return m;
    }

    /** Create (id null) or fully replace a routine with its steps. */
    @PutMapping({"", "/{id}"})
    @Transactional
    Map<String, Object> save(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable(required = false) UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        List<String> cols = List.of("name:text", "kind:text", "description:text", "reminder_time:time", "days:text");
        UUID rid;
        if (id == null) rid = Crud.insert(jdbc, "routines", Map.of("workspace_id", ws, "user_id", u), cols, b, "name");
        else { own(ws, u, id); rid = id; Crud.update(jdbc, "routines", "id = :id", Map.of("id", id), cols, b, null); }
        if (b.get("steps") instanceof List<?> steps) {
            jdbc.sql("delete from routine_steps where routine_id = ?").param(rid).update();
            int i = 0;
            for (Object o : steps) {
                if (!(o instanceof Map<?, ?> s) || s.get("title") == null || s.get("title").toString().isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "Every step needs a title");
                Object cl = s.get("checklist"); String[] items = cl instanceof List<?> l ? l.stream().map(String::valueOf).filter(x -> !x.isBlank()).toArray(String[]::new) : new String[0];
                if (s.get("habitId") != null && jdbc.sql("select count(*) from habits where id = ? and workspace_id = ? and user_id = ?").param(UUID.fromString(s.get("habitId").toString())).param(ws).param(u).query(Long.class).single() == 0) throw ApiException.notFound("Habit");
                jdbc.sql("insert into routine_steps(routine_id, title, minutes, optional, condition_days, habit_id, checklist, sort_order) values (?,?,cast(? as int),?,?,cast(? as uuid),?,?)")
                    .param(rid).param(s.get("title").toString().trim()).param(s.get("minutes") == null ? null : s.get("minutes").toString()).param(Boolean.parseBoolean(String.valueOf(s.get("optional"))))
                    .param(s.get("conditionDays") == null || s.get("conditionDays").toString().isBlank() ? null : s.get("conditionDays").toString()).param(s.get("habitId") == null ? null : s.get("habitId").toString()).param(items).param(i++).update();
            }
        }
        return Map.of("id", rid);
    }

    @PostMapping("/{id}/duplicate")
    @Transactional
    Map<String, Object> duplicate(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, u, id);
        UUID n = jdbc.sql("insert into routines(workspace_id, user_id, name, kind, description, reminder_time, days) select workspace_id, user_id, name || ' (copy)', kind, description, reminder_time, days from routines where id = ? returning id").param(id).query(UUID.class).single();
        jdbc.sql("insert into routine_steps(routine_id, title, minutes, optional, condition_days, habit_id, checklist, sort_order) select ?, title, minutes, optional, condition_days, habit_id, checklist, sort_order from routine_steps where routine_id = ?").param(n).param(id).update();
        return Map.of("id", n);
    }

    @DeleteMapping("/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, u, id); jdbc.sql("update routines set archived_at = now() where id = ?").param(id).update(); }

    /** Record a finished run. Completed steps with a linked habit log that habit for the run date. */
    @PostMapping("/{id}/runs")
    @Transactional
    Map<String, Object> finish(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, u, id);
        LocalDate date = b.get("date") == null ? zones.today(u) : LocalDate.parse(b.get("date").toString());
        Set<UUID> valid = new HashSet<>(jdbc.sql("select id from routine_steps where routine_id = ?").param(id).query(UUID.class).list());
        List<UUID> done = ids(b.get("done"), valid), skipped = ids(b.get("skipped"), valid);
        UUID run = jdbc.sql("insert into routine_runs(routine_id, user_id, run_date, finished_at, steps_done, steps_total, skipped) values (?,?,?,now(),?,?,?) returning id")
            .param(id).param(u).param(date).param(done.size()).param(valid.size()).param(skipped.stream().map(UUID::toString).toArray(String[]::new)).query(UUID.class).single();
        int habits = 0;
        for (UUID s : done) habits += jdbc.sql("""
            insert into habit_logs(habit_id, log_date, value) select h.id, ?, greatest(h.target, 1) from routine_steps s join habits h on h.id = s.habit_id
            where s.id = ? and h.user_id = ? on conflict (habit_id, log_date) do nothing""").param(date).param(s).param(u).update();
        return Map.of("id", run, "habitsLogged", habits);
    }
    private static List<UUID> ids(Object o, Set<UUID> valid) {
        List<UUID> out = new ArrayList<>();
        if (o instanceof List<?> l) for (Object x : l) { UUID id = UUID.fromString(x.toString()); if (valid.contains(id)) out.add(id); }
        return out;
    }
    private void own(UUID ws, UUID u, UUID id) { if (jdbc.sql("select count(*) from routines where id = ? and workspace_id = ? and user_id = ? and archived_at is null").param(id).param(ws).param(u).query(Long.class).single() == 0) throw ApiException.notFound("Routine"); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
