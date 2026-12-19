package app.lifeos.analytics;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.common.UserZone;
import app.lifeos.workspace.WorkspaceService;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Descriptive analytics over the user's own records. Days are bucketed in the user's time zone. Shows what happened, not why. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/analytics")
public class AnalyticsController {
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final UserZone zones;
    public AnalyticsController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { this.jdbc = jdbc; this.workspaces = workspaces; this.zones = zones; }

    @GetMapping("/summary")
    Map<String, Object> summary(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        UUID u = UUID.fromString(j.getSubject()); workspaces.requireRole(ws, u, "viewer");
        ZoneId z = zones.of(u); LocalDate end = to != null ? to : LocalDate.now(z), start = from != null ? from : end.minusDays(29);
        if (start.isAfter(end) || end.toEpochDay() - start.toEpochDay() > 800) throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid range (max about 2 years)");
        var f = java.sql.Timestamp.from(start.atStartOfDay(z).toInstant()); var t = java.sql.Timestamp.from(end.plusDays(1).atStartOfDay(z).toInstant()); String tz = z.getId();
        Map<String, Object> o = new LinkedHashMap<>(); o.put("from", start); o.put("to", end);
        o.put("tasksCompletedPerDay", Crud.rows(jdbc.sql("select (completed_at at time zone ?)::date as day, count(*) completed from tasks where workspace_id = ? and completed_at >= ? and completed_at < ? group by 1 order by 1").param(tz).param(ws).param(f).param(t).query().listOfRows()));
        o.put("tasksByPriority", Crud.rows(jdbc.sql("select priority, count(*) total, count(*) filter (where status = 'done') done from tasks where workspace_id = ? and deleted_at is null and created_at >= ? and created_at < ? group by 1 order by 1").param(ws).param(f).param(t).query().listOfRows()));
        o.put("tasksOverdue", jdbc.sql("select count(*) from tasks where workspace_id = ? and deleted_at is null and status in ('todo','in_progress') and due_date < ?").param(ws).param(LocalDate.now(z)).query(Long.class).single());
        o.put("deadlines", Crud.rows(jdbc.sql("select count(*) filter (where completed_at::date <= due_date) on_time, count(*) filter (where completed_at::date > due_date) late from tasks where workspace_id = ? and due_date between ? and ? and completed_at is not null").param(ws).param(start).param(end).query().listOfRows()).get(0));
        o.put("focusMinutesPerDay", Crud.rows(jdbc.sql("select (started_at at time zone ?)::date as day, round(sum(extract(epoch from (ended_at - started_at)) / 60))::int minutes from focus_sessions where user_id = ? and workspace_id = ? and status = 'completed' and started_at >= ? and started_at < ? group by 1 order by 1").param(tz).param(u).param(ws).param(f).param(t).query().listOfRows()));
        o.put("timeByCategory", Crud.rows(jdbc.sql("select coalesce(c.name, 'Uncategorised') category, round(sum(extract(epoch from (e.ended_at - e.started_at)) / 60))::int minutes from time_entries e left join time_categories c on c.id = e.category_id where e.user_id = ? and e.workspace_id = ? and e.ended_at is not null and e.started_at >= ? and e.started_at < ? group by 1 order by 2 desc").param(u).param(ws).param(f).param(t).query().listOfRows()));
        o.put("estimateVsActual", Crud.rows(jdbc.sql("select coalesce(sum(estimate_minutes),0)::int estimated, coalesce(sum(actual_minutes),0)::int actual, count(*) tasks from tasks where workspace_id = ? and completed_at >= ? and completed_at < ? and estimate_minutes is not null and actual_minutes is not null").param(ws).param(f).param(t).query().listOfRows()).get(0));
        o.put("habitConsistency", Crud.rows(jdbc.sql("select h.id, h.name, count(l.log_date) filter (where l.log_date between ? and ?) logged_days from habits h left join habit_logs l on l.habit_id = h.id where h.user_id = ? and h.workspace_id = ? and h.archived_at is null group by h.id, h.name order by h.name").param(start).param(end).param(u).param(ws).query().listOfRows()));
        o.put("periodDays", end.toEpochDay() - start.toEpochDay() + 1);
        o.put("routineRuns", jdbc.sql("select count(*) from routine_runs r join routines x on x.id = r.routine_id where r.user_id = ? and x.workspace_id = ? and r.finished_at >= ? and r.finished_at < ?").param(u).param(ws).param(f).param(t).query(Long.class).single());
        o.put("goals", Crud.rows(jdbc.sql("select id, title, status, current_value, target_value, target_date from goals where workspace_id = ? and status in ('active','achieved') order by target_date nulls last limit 20").param(ws).query().listOfRows()));
        o.put("wellbeing", Crud.rows(jdbc.sql("select l.log_date, m.name, l.value from wellness_logs l join wellness_metrics m on m.id = l.metric_id where m.user_id = ? and m.workspace_id = ? and m.code in ('mood','energy','stress') and l.log_date between ? and ? order by 1").param(u).param(ws).param(start).param(end).query().listOfRows()));
        return o;
    }

    /** Raw tidy CSV of daily numbers; cells starting with = + - @ are neutralised. */
    @GetMapping(value = "/export.csv", produces = "text/csv")
    ResponseEntity<String> csv(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        var s = summary(j, ws, from, to); StringBuilder sb = new StringBuilder("metric,date,value\n");
        for (var r : (List<Map<String, Object>>) s.get("tasksCompletedPerDay")) sb.append("tasks_completed,").append(r.get("day")).append(',').append(r.get("completed")).append('\n');
        for (var r : (List<Map<String, Object>>) s.get("focusMinutesPerDay")) sb.append("focus_minutes,").append(r.get("day")).append(',').append(r.get("minutes")).append('\n');
        for (var r : (List<Map<String, Object>>) s.get("wellbeing")) sb.append(esc(r.get("name") + "")).append(',').append(r.get("logDate")).append(',').append(r.get("value")).append('\n');
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=analytics.csv").header("X-Content-Type-Options", "nosniff").body(sb.toString());
    }
    private static String esc(String v) { String x = v.replace("\"", "\"\""); if (!x.isEmpty() && "=+-@\t\r".indexOf(x.charAt(0)) >= 0) x = "'" + x; return "\"" + x + "\""; }
}
