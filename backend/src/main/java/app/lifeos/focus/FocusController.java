package app.lifeos.focus;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.workspace.WorkspaceService;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * Focus sessions are timestamp-based, so a reload, crash or second device recovers the running session exactly (GET /current).
 * Completed sessions also become time entries and add to the task's actual minutes. No app/website blocking is claimed anywhere.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/focus")
public class FocusController {
    private final JdbcClient jdbc; private final WorkspaceService workspaces;
    public FocusController(JdbcClient jdbc, WorkspaceService workspaces) { this.jdbc = jdbc; this.workspaces = workspaces; }

    private static final String SEL = "select f.id, f.task_id, t.title task_title, f.mode, f.planned_minutes, f.started_at, f.ended_at, f.status, f.interruptions, f.notes from focus_sessions f left join tasks t on t.id = f.task_id ";

    @GetMapping("/current")
    Map<String, Object> current(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        var r = Crud.rows(jdbc.sql(SEL + "where f.user_id = ? and f.workspace_id = ? and f.status = 'running'").param(u).param(ws).query().listOfRows()).stream().findFirst().orElse(null);
        return r == null ? Map.of() : r;
    }

    @PostMapping
    Map<String, Object> start(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        if (b.get("taskId") != null && jdbc.sql("select count(*) from tasks where id = ? and workspace_id = ?").param(UUID.fromString(b.get("taskId").toString())).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Task");
        if (jdbc.sql("select count(*) from focus_sessions where user_id = ? and status = 'running'").param(u).query(Long.class).single() > 0) throw ApiException.conflict("A focus session is already running");
        return Map.of("id", Crud.insert(jdbc, "focus_sessions", Map.of("workspace_id", ws, "user_id", u), List.of("task_id:uuid", "mode:text", "planned_minutes:int"), b));
    }

    @PostMapping("/{id}/interrupt")
    Map<String, Object> interrupt(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody(required = false) Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, u, id);
        jdbc.sql("update focus_sessions set interruptions = interruptions + 1 where id = ?").param(id).update();
        if (b != null && b.get("note") != null && !b.get("note").toString().isBlank()) jdbc.sql("insert into focus_distractions(session_id, note) values (?,?)").param(id).param(b.get("note").toString().trim()).update();
        return Map.of("interruptions", jdbc.sql("select interruptions from focus_sessions where id = ?").param(id).query(Integer.class).single());
    }

    /** status: completed | abandoned. Completed (and partial abandoned >= 1 min) sessions are logged as time. */
    @PostMapping("/{id}/end")
    @Transactional
    Map<String, Object> end(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, u, id);
        String status = String.valueOf(b.getOrDefault("status", "completed"));
        if (!status.equals("completed") && !status.equals("abandoned")) throw new ApiException(HttpStatus.BAD_REQUEST, "status must be completed or abandoned");
        var s = jdbc.sql("select task_id, started_at, planned_minutes, mode from focus_sessions where id = ? and status = 'running'").param(id).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.conflict("Session already ended"));
        Instant start = ((java.sql.Timestamp) s.get("started_at")).toInstant(), end = Instant.now();
        Integer planned = (Integer) s.get("planned_minutes");
        if (b.get("endAt") != null) { Instant e = Instant.parse(b.get("endAt").toString()); if (e.isAfter(start) && e.isBefore(end)) end = e; }   // e.g. timer finished while the tab was closed
        if (planned != null && "completed".equals(status) && Duration.between(start, end).toMinutes() > planned + 5 && !"stopwatch".equals(s.get("mode"))) end = start.plus(Duration.ofMinutes(planned));
        jdbc.sql("update focus_sessions set status = ?, ended_at = ?, notes = coalesce(?, notes) where id = ?").param(status).param(java.sql.Timestamp.from(end)).param(b.get("notes")).param(id).update();
        long mins = Duration.between(start, end).toMinutes();
        if (mins >= 1) {
            jdbc.sql("insert into time_entries(workspace_id, user_id, task_id, started_at, ended_at, source, note) values (?,?,?,?,?,'focus','Focus session')").param(ws).param(u).param(s.get("task_id")).param(java.sql.Timestamp.from(start)).param(java.sql.Timestamp.from(end)).update();
            if (s.get("task_id") != null) jdbc.sql("update tasks set actual_minutes = actual_minutes + ? where id = ?").param((int) mins).param(s.get("task_id")).update();
        }
        return Map.of("minutes", mins, "status", status);
    }

    @GetMapping("/sessions")
    List<Map<String, Object>> sessions(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "30") int limit) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        return Crud.rows(jdbc.sql(SEL + "where f.user_id = ? and f.workspace_id = ? and f.status <> 'running' order by f.started_at desc limit ?").param(u).param(ws).param(Math.max(1, Math.min(limit, 200))).query().listOfRows());
    }
    @GetMapping("/{id}/distractions")
    List<Map<String, Object>> distractions(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); own(ws, u, id); return Crud.rows(jdbc.sql("select note, at from focus_distractions where session_id = ? order by at").param(id).query().listOfRows()); }

    /** Daily + weekly focus report. */
    @GetMapping("/report")
    Map<String, Object> report(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "14") int days, @RequestParam(required = false) String tz) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); int n = Math.max(1, Math.min(days, 366));
        String zone = zoneOf(tz);
        var byDay = Crud.rows(jdbc.sql("""
            select (started_at at time zone ?)::date as day, count(*) sessions, coalesce(sum(extract(epoch from (ended_at - started_at)) / 60),0)::int minutes, coalesce(sum(interruptions),0)::int interruptions
            from focus_sessions where user_id = ? and workspace_id = ? and status = 'completed' and started_at >= now() - make_interval(days => ?) group by 1 order by 1""").param(zone).param(u).param(ws).param(n).query().listOfRows());
        int total = byDay.stream().mapToInt(r -> ((Number) r.get("minutes")).intValue()).sum(), sessions = byDay.stream().mapToInt(r -> ((Number) r.get("sessions")).intValue()).sum();
        long abandoned = jdbc.sql("select count(*) from focus_sessions where user_id = ? and workspace_id = ? and status = 'abandoned' and started_at >= now() - make_interval(days => ?)").param(u).param(ws).param(n).query(Long.class).single();
        return Map.of("days", n, "byDay", byDay, "totalMinutes", total, "sessions", sessions, "abandoned", abandoned, "avgSessionMinutes", sessions == 0 ? 0 : total / sessions);
    }

    private static String zoneOf(String tz) { try { return ZoneId.of(tz == null ? "UTC" : tz).getId(); } catch (Exception e) { return "UTC"; } }
    private void own(UUID ws, UUID u, UUID id) { if (jdbc.sql("select count(*) from focus_sessions where id = ? and workspace_id = ? and user_id = ?").param(id).param(ws).param(u).query(Long.class).single() == 0) throw ApiException.notFound("Session"); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
