package app.lifeos.goal;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.workspace.WorkspaceService;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Goals across horizons with measurable progress, links to tasks/projects/habits, a goal tree and honest "needs attention" signals. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/goals")
public class GoalController {
    static final List<String> COLS = List.of("title:text", "horizon:text", "framework:text", "purpose:text", "obstacles:text", "resources:text", "completion_criteria:text", "start_value:numeric",
        "target_value:numeric", "current_value:numeric", "unit:text", "target_date:date", "review_frequency:text", "status:text", "life_area_id:uuid", "parent_id:uuid");
    private final JdbcClient jdbc; private final WorkspaceService workspaces;
    public GoalController(JdbcClient jdbc, WorkspaceService workspaces) { this.jdbc = jdbc; this.workspaces = workspaces; }

    /** Progress: measured value when start/target/current are set, otherwise the share of done linked tasks + milestones. */
    static int progress(BigDecimal start, BigDecimal target, BigDecimal cur, long done, long total) {
        if (target != null && cur != null) {
            BigDecimal s = start == null ? BigDecimal.ZERO : start, span = target.subtract(s);
            if (span.signum() != 0) return Math.max(0, Math.min(100, cur.subtract(s).multiply(BigDecimal.valueOf(100)).divide(span, 0, java.math.RoundingMode.HALF_UP).intValue()));
        }
        return total == 0 ? 0 : (int) (done * 100 / total);
    }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        workspaces.requireRole(ws, uid(j), "viewer");
        var rows = Crud.rows(jdbc.sql("""
            select g.id, g.parent_id, g.title, g.horizon, g.framework, g.purpose, g.obstacles, g.resources, g.completion_criteria, g.start_value, g.target_value, g.current_value, g.unit, g.target_date,
              g.review_frequency, g.status, g.life_area_id, g.updated_at,
              (select count(*) from goal_links l where l.goal_id = g.id) link_count,
              (select count(*) from goals c where c.parent_id = g.id) child_count,
              (select count(*) from goal_links l join tasks t on t.id = l.ref_id where l.goal_id = g.id and l.kind = 'task' and t.deleted_at is null) task_total,
              (select count(*) from goal_links l join tasks t on t.id = l.ref_id where l.goal_id = g.id and l.kind = 'task' and t.deleted_at is null and t.status = 'done') task_done,
              (select count(*) from goal_milestones m where m.goal_id = g.id) ms_total,
              (select count(*) from goal_milestones m where m.goal_id = g.id and m.done_at is not null) ms_done,
              greatest(g.updated_at, coalesce((select max(u.created_at) from goal_updates u where u.goal_id = g.id), g.updated_at),
                       coalesce((select max(t.completed_at) from goal_links l join tasks t on t.id = l.ref_id where l.goal_id = g.id and l.kind = 'task'), g.updated_at)) last_activity
            from goals g where g.workspace_id = ? order by g.target_date nulls last, g.created_at""").param(ws).query().listOfRows());
        for (var r : rows) {
            long total = ((Number) r.get("taskTotal")).longValue() + ((Number) r.get("msTotal")).longValue(), done = ((Number) r.get("taskDone")).longValue() + ((Number) r.get("msDone")).longValue();
            r.put("progressPct", progress((BigDecimal) r.get("startValue"), (BigDecimal) r.get("targetValue"), (BigDecimal) r.get("currentValue"), done, total));
            boolean active = "active".equals(r.get("status"));
            r.put("noActions", active && ((Number) r.get("linkCount")).longValue() == 0 && ((Number) r.get("childCount")).longValue() == 0);
            long idle = (System.currentTimeMillis() - ((java.sql.Timestamp) r.get("lastActivity")).getTime()) / 86_400_000L;
            r.put("stalledDays", active && idle >= 30 ? idle : null);
            r.put("suggestion", !active ? null : ((Boolean) r.get("noActions")) ? "No tasks, projects or habits are linked yet. Add one concrete next action."
                : idle >= 30 ? "No activity for " + idle + " days. Log an update, adjust the target, or pause the goal." : null);
        }
        return rows;
    }

    @GetMapping("/{id}")
    Map<String, Object> get(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "viewer");
        var g = list(j, ws).stream().filter(x -> id.equals(x.get("id"))).findFirst().orElseThrow(() -> ApiException.notFound("Goal"));
        var m = new LinkedHashMap<>(g);
        m.put("milestones", Crud.rows(jdbc.sql("select id, title, due_date, done_at from goal_milestones where goal_id = ? order by due_date nulls last, title").param(id).query().listOfRows()));
        m.put("updates", Crud.rows(jdbc.sql("select id, note, value, created_at from goal_updates where goal_id = ? order by created_at desc limit 100").param(id).query().listOfRows()));
        m.put("tasks", Crud.rows(jdbc.sql("select t.id, t.title, t.status from goal_links l join tasks t on t.id = l.ref_id where l.goal_id = ? and l.kind = 'task' and t.deleted_at is null").param(id).query().listOfRows()));
        m.put("projects", Crud.rows(jdbc.sql("select p.id, p.name, p.status from goal_links l join projects p on p.id = l.ref_id where l.goal_id = ? and l.kind = 'project'").param(id).query().listOfRows()));
        m.put("habits", Crud.rows(jdbc.sql("select h.id, h.name from goal_links l join habits h on h.id = l.ref_id where l.goal_id = ? and l.kind = 'habit'").param(id).query().listOfRows()));
        return m;
    }

    @PostMapping
    @Transactional
    Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); checkParent(ws, null, b);
        UUID id = Crud.insert(jdbc, "goals", Map.of("workspace_id", ws), COLS, b, "title");
        return Map.of("id", id);
    }

    @PatchMapping("/{id}")
    @Transactional
    void update(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); checkParent(ws, id, b);
        String extra = "updated_at = now()" + (b.containsKey("status") ? ", completed_at = case when cast(:st as text) = 'achieved' then coalesce(completed_at, now()) else null end" : "");
        var p = new HashMap<String, Object>(Map.of("id", id, "ws", ws)); if (b.containsKey("status")) p.put("st", String.valueOf(b.get("status")));
        if (Crud.update(jdbc, "goals", "id = :id and workspace_id = :ws", p, COLS, b, extra) == 0) throw ApiException.notFound("Goal");
    }

    @DeleteMapping("/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "admin");
        if (jdbc.sql("delete from goals where id = ? and workspace_id = ?").param(id).param(ws).update() == 0) throw ApiException.notFound("Goal"); }

    /** Progress journal entry; a value also becomes the goal's current value (history keeps every reading). */
    @PostMapping("/{id}/updates")
    @Transactional
    void addUpdate(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); own(ws, id);
        Object v = b.get("value");
        jdbc.sql("insert into goal_updates(goal_id, note, value, created_by) values (?,?,cast(? as numeric),?)").param(id).param(b.get("note")).param(v == null ? null : v.toString()).param(u).update();
        if (v != null) jdbc.sql("update goals set current_value = cast(? as numeric), updated_at = now() where id = ?").param(v.toString()).param(id).update();
        else jdbc.sql("update goals set updated_at = now() where id = ?").param(id).update();
    }

    @PostMapping("/{id}/links") void link(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, String> b) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id);
        String kind = b.get("kind"); UUID ref = UUID.fromString(b.get("refId"));
        String table = switch (String.valueOf(kind)) { case "task" -> "tasks"; case "project" -> "projects"; case "habit" -> "habits"; default -> throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "kind must be task, project or habit"); };
        if (jdbc.sql("select count(*) from " + table + " where id = ? and workspace_id = ?").param(ref).param(ws).query(Long.class).single() == 0) throw ApiException.notFound(kind);
        jdbc.sql("insert into goal_links(goal_id, kind, ref_id) values (?,?,?) on conflict do nothing").param(id).param(kind).param(ref).update(); }
    @DeleteMapping("/{id}/links/{kind}/{ref}") void unlink(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable String kind, @PathVariable UUID ref) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); jdbc.sql("delete from goal_links where goal_id = ? and kind = ? and ref_id = ?").param(id).param(kind).param(ref).update(); }

    @PostMapping("/{id}/milestones") Map<String, Object> addMs(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); return Map.of("id", Crud.insert(jdbc, "goal_milestones", Map.of("goal_id", id), List.of("title:text", "due_date:date"), b, "title")); }
    @PatchMapping("/{id}/milestones/{mid}") void patchMs(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID mid, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id);
        jdbc.sql("update goal_milestones set done_at = case when ? then coalesce(done_at, now()) else null end where id = ? and goal_id = ?").param(Boolean.parseBoolean(String.valueOf(b.get("done")))).param(mid).param(id).update(); }
    @DeleteMapping("/{id}/milestones/{mid}") void delMs(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID mid) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); jdbc.sql("delete from goal_milestones where id = ? and goal_id = ?").param(mid).param(id).update(); }

    /** Parent must be in the same workspace and must not create a cycle. */
    private void checkParent(UUID ws, UUID self, Map<String, Object> b) {
        Object p = b.get("parentId"); if (p == null || p.toString().isBlank()) return;
        UUID parent = UUID.fromString(p.toString());
        if (jdbc.sql("select count(*) from goals where id = ? and workspace_id = ?").param(parent).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Parent goal");
        if (self != null && (self.equals(parent) || jdbc.sql("""
            with recursive up(id) as (select parent_id from goals where id = ? union select g.parent_id from goals g join up on g.id = up.id where g.parent_id is not null)
            select exists(select 1 from up where id = ?)""").param(parent).param(self).query(Boolean.class).single())) throw ApiException.conflict("A goal cannot be its own ancestor");
    }
    private void own(UUID ws, UUID id) { if (jdbc.sql("select count(*) from goals where id = ? and workspace_id = ?").param(id).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Goal"); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
