package app.lifeos.project;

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

/** Personal project management: projects, milestones, risks/issues/decisions/meetings/notes, dependencies, health, workload. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/projects")
public class ProjectController {
    static final List<String> COLS = List.of("name:text", "description:text", "objectives:text", "status:text", "phase:text", "start_date:date", "target_date:date", "budget:numeric",
        "spent:numeric", "estimate_minutes:int", "retrospective:text", "life_area_id:uuid");
    static final List<String> MS = List.of("title:text", "phase:text", "due_date:date", "sort_order:int");
    static final List<String> EN = List.of("kind:text", "title:text", "body:text", "status:text", "severity:smallint", "entry_date:date");

    private final JdbcClient jdbc; private final WorkspaceService workspaces;
    public ProjectController(JdbcClient jdbc, WorkspaceService workspaces) { this.jdbc = jdbc; this.workspaces = workspaces; }

    private static final String LIST_SQL = """
        select p.id, p.name, p.description, p.objectives, p.status, p.phase, p.start_date, p.target_date, p.budget, p.spent, p.estimate_minutes, p.retrospective, p.life_area_id, p.archived_at,
          (select count(*) from project_tasks pt join tasks t on t.id = pt.task_id where pt.project_id = p.id and t.deleted_at is null) task_count,
          (select count(*) from project_tasks pt join tasks t on t.id = pt.task_id where pt.project_id = p.id and t.deleted_at is null and t.status = 'done') task_done,
          (select coalesce(sum(t.estimate_minutes),0) from project_tasks pt join tasks t on t.id = pt.task_id where pt.project_id = p.id and t.deleted_at is null and t.status not in ('done','cancelled')) open_estimate_minutes,
          (select coalesce(sum(extract(epoch from (e.ended_at - e.started_at)) / 60),0)::int from time_entries e where e.project_id = p.id and e.ended_at is not null) actual_minutes,
          (select count(*) from project_milestones m where m.project_id = p.id) milestone_count,
          (select count(*) from project_milestones m where m.project_id = p.id and m.done_at is not null) milestone_done,
          (select count(*) from project_milestones m where m.project_id = p.id and m.done_at is null and m.due_date < current_date) milestone_overdue,
          (select count(*) from project_entries x where x.project_id = p.id and x.kind in ('risk','issue') and x.status = 'open') open_issues
        from projects p where p.workspace_id = :ws""";

    private List<Map<String, Object>> decorate(List<Map<String, Object>> rows) {
        List<Map<String, Object>> out = Crud.rows(rows);
        for (var r : out) {
            long tc = ((Number) r.get("taskCount")).longValue(), td = ((Number) r.get("taskDone")).longValue(), mc = ((Number) r.get("milestoneCount")).longValue(), md = ((Number) r.get("milestoneDone")).longValue();
            int pct = tc > 0 ? (int) (td * 100 / tc) : mc > 0 ? (int) (md * 100 / mc) : 0;
            r.put("progressPct", pct);
            var h = ProjectHealth.assess((String) r.get("status"), d(r.get("startDate")), d(r.get("targetDate")), pct, ((Number) r.get("openIssues")).longValue(), ((Number) r.get("milestoneOverdue")).longValue(), LocalDate.now());
            r.put("health", h.level()); r.put("healthReason", h.reason());
        }
        return out;
    }
    private static LocalDate d(Object o) { return o == null ? null : ((java.sql.Date) o).toLocalDate(); }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "false") boolean archived) {
        workspaces.requireRole(ws, uid(j), "viewer");
        return decorate(jdbc.sql(LIST_SQL + " and (p.archived_at is not null) = :arch order by p.target_date nulls last, p.created_at").param("ws", ws).param("arch", archived).query().listOfRows());
    }

    @GetMapping("/{id}")
    Map<String, Object> get(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "viewer");
        var p = decorate(jdbc.sql(LIST_SQL + " and p.id = :id").param("ws", ws).param("id", id).query().listOfRows()).stream().findFirst().orElseThrow(() -> ApiException.notFound("Project"));
        var m = new LinkedHashMap<>(p);
        m.put("milestones", Crud.rows(jdbc.sql("select id, title, phase, due_date, done_at, sort_order from project_milestones where project_id = ? order by sort_order, due_date nulls last, title").param(id).query().listOfRows()));
        m.put("entries", Crud.rows(jdbc.sql("select id, kind, title, body, status, severity, entry_date from project_entries where project_id = ? order by entry_date desc, created_at desc").param(id).query().listOfRows()));
        m.put("tasks", Crud.rows(jdbc.sql("select t.id, t.title, t.status, t.due_date, t.priority, t.estimate_minutes from project_tasks pt join tasks t on t.id = pt.task_id where pt.project_id = ? and t.deleted_at is null order by t.status = 'done', t.due_date nulls last").param(id).query().listOfRows()));
        m.put("dependsOn", Crud.rows(jdbc.sql("select p.id, p.name, p.status from project_dependencies d join projects p on p.id = d.depends_on_project_id where d.project_id = ?").param(id).query().listOfRows()));
        return m;
    }

    @PostMapping
    Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        return Map.of("id", Crud.insert(jdbc, "projects", Map.of("workspace_id", ws, "created_by", u), COLS, b, "name"));
    }

    @PatchMapping("/{id}")
    void update(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member");
        if (Crud.update(jdbc, "projects", "id = :id and workspace_id = :ws", Map.of("id", id, "ws", ws), COLS, b, "updated_at = now()") == 0) throw ApiException.notFound("Project");
    }

    @PostMapping("/{id}/archive") void archive(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam(defaultValue = "true") boolean on) {
        workspaces.requireRole(ws, uid(j), "member");
        if (jdbc.sql("update projects set archived_at = case when ? then now() else null end where id = ? and workspace_id = ?").param(on).param(id).param(ws).update() == 0) throw ApiException.notFound("Project"); }

    @DeleteMapping("/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "admin");
        if (jdbc.sql("delete from projects where id = ? and workspace_id = ?").param(id).param(ws).update() == 0) throw ApiException.notFound("Project"); }

    /** Duplicate a project with milestones (dates cleared) and fresh copies of its open tasks. */
    @PostMapping("/{id}/duplicate")
    @Transactional
    Map<String, Object> duplicate(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, id);
        UUID n = jdbc.sql("""
            insert into projects(workspace_id, life_area_id, name, description, objectives, status, phase, budget, estimate_minutes, created_by)
            select workspace_id, life_area_id, name || ' (copy)', description, objectives, 'planning', phase, budget, estimate_minutes, ? from projects where id = ? returning id""").param(u).param(id).query(UUID.class).single();
        jdbc.sql("insert into project_milestones(project_id, title, phase, sort_order) select ?, title, phase, sort_order from project_milestones where project_id = ?").param(n).param(id).update();
        var tasks = jdbc.sql("select t.id from project_tasks pt join tasks t on t.id = pt.task_id where pt.project_id = ? and t.deleted_at is null and t.status not in ('done','cancelled')").param(id).query(UUID.class).list();
        for (UUID t : tasks) {
            UUID c = jdbc.sql("""
                insert into tasks(workspace_id, life_area_id, title, description, priority, importance, urgency, energy, difficulty, value, estimate_minutes, created_by)
                select workspace_id, life_area_id, title, description, priority, importance, urgency, energy, difficulty, value, estimate_minutes, ? from tasks where id = ? returning id""").param(u).param(t).query(UUID.class).single();
            jdbc.sql("insert into project_tasks(project_id, task_id) values (?,?)").param(n).param(c).update();
        }
        return Map.of("id", n);
    }

    // ---- tasks ----
    @PostMapping("/{id}/tasks/{taskId}") void link(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID taskId) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id);
        if (jdbc.sql("select count(*) from tasks where id = ? and workspace_id = ?").param(taskId).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Task");
        jdbc.sql("insert into project_tasks(project_id, task_id) values (?,?) on conflict (task_id) do update set project_id = excluded.project_id").param(id).param(taskId).update(); }
    @DeleteMapping("/{id}/tasks/{taskId}") void unlink(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID taskId) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); jdbc.sql("delete from project_tasks where project_id = ? and task_id = ?").param(id).param(taskId).update(); }

    // ---- milestones ----
    @PostMapping("/{id}/milestones") Map<String, Object> addMs(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); return Map.of("id", Crud.insert(jdbc, "project_milestones", Map.of("project_id", id), MS, b, "title")); }
    @PatchMapping("/{id}/milestones/{mid}") void patchMs(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID mid, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id);
        Object done = b.get("done");
        if (done != null) jdbc.sql("update project_milestones set done_at = case when ? then coalesce(done_at, now()) else null end where id = ? and project_id = ?").param(Boolean.parseBoolean(done.toString())).param(mid).param(id).update();
        if (b.keySet().stream().anyMatch(k -> !k.equals("done"))) Crud.update(jdbc, "project_milestones", "id = :id and project_id = :p", Map.of("id", mid, "p", id), MS, b, null); }
    @DeleteMapping("/{id}/milestones/{mid}") void delMs(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID mid) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); jdbc.sql("delete from project_milestones where id = ? and project_id = ?").param(mid).param(id).update(); }

    // ---- risks / issues / decisions / meetings / notes / deliverables ----
    @PostMapping("/{id}/entries") Map<String, Object> addEntry(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); return Map.of("id", Crud.insert(jdbc, "project_entries", Map.of("project_id", id), EN, b, "kind", "title")); }
    @PatchMapping("/{id}/entries/{eid}") void patchEntry(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID eid, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); Crud.update(jdbc, "project_entries", "id = :id and project_id = :p", Map.of("id", eid, "p", id), EN, b, null); }
    @DeleteMapping("/{id}/entries/{eid}") void delEntry(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID eid) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); jdbc.sql("delete from project_entries where id = ? and project_id = ?").param(eid).param(id).update(); }

    // ---- cross-project dependencies (cycle-checked) ----
    @PostMapping("/{id}/dependencies/{dep}")
    void addDep(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID dep) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); own(ws, dep);
        boolean cycle = jdbc.sql("""
            with recursive r(p) as (select depends_on_project_id from project_dependencies where project_id = ? union select d.depends_on_project_id from project_dependencies d join r on d.project_id = r.p)
            select exists(select 1 from r where p = ?)""").param(dep).param(id).query(Boolean.class).single();
        if (cycle || id.equals(dep)) throw ApiException.conflict("That dependency would create a cycle");
        jdbc.sql("insert into project_dependencies(project_id, depends_on_project_id) values (?,?) on conflict do nothing").param(id).param(dep).update(); }
    @DeleteMapping("/{id}/dependencies/{dep}") void delDep(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID dep) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); jdbc.sql("delete from project_dependencies where project_id = ? and depends_on_project_id = ?").param(id).param(dep).update(); }

    /** Personal workload: open estimated work across active projects against the next N working days of capacity. */
    @GetMapping("/workload")
    Map<String, Object> workload(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "14") int days) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        var rows = Crud.rows(jdbc.sql("""
            select p.id, p.name, coalesce(sum(t.estimate_minutes) filter (where t.status not in ('done','cancelled')),0)::int open_minutes,
                   count(t.id) filter (where t.status not in ('done','cancelled') and t.estimate_minutes is null) unestimated
            from projects p left join project_tasks pt on pt.project_id = p.id left join tasks t on t.id = pt.task_id and t.deleted_at is null
            where p.workspace_id = ? and p.archived_at is null and p.status in ('planning','active') group by p.id, p.name order by open_minutes desc""").param(ws).query().listOfRows());
        var pref = jdbc.sql("select working_days, extract(epoch from (work_end - work_start))/60 - lunch_minutes as day_minutes from planning_prefs where user_id = ?").param(u).query().listOfRows().stream().findFirst().orElse(null);
        int perDay = pref == null ? 465 : ((Number) pref.get("day_minutes")).intValue();
        int workDays = pref == null ? 5 : ((String) pref.get("working_days")).split(",").length;
        int capacity = (int) Math.round(days / 7.0 * workDays) * perDay;
        int open = rows.stream().mapToInt(r -> ((Number) r.get("openMinutes")).intValue()).sum();
        return Map.of("projects", rows, "openMinutes", open, "capacityMinutes", capacity, "days", days, "overCapacity", open > capacity);
    }

    private void own(UUID ws, UUID id) { if (jdbc.sql("select count(*) from projects where id = ? and workspace_id = ?").param(id).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Project"); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
