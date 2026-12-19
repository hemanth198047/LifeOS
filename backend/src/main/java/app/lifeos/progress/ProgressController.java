package app.lifeos.progress;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.workspace.WorkspaceService;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * Optional, off by default. Points are derived from work you actually did (no streak-loss penalties, timers or random rewards), so there is nothing to "farm" or lose.
 * Rewards are things the user defines for themselves and spends points on.
 */
@RestController
@RequestMapping("/api/v1")
public class ProgressController {
    private final JdbcClient jdbc; private final WorkspaceService workspaces;
    public ProgressController(JdbcClient jdbc, WorkspaceService workspaces) { this.jdbc = jdbc; this.workspaces = workspaces; }

    @GetMapping("/me/settings") Map<String, Object> settings(@AuthenticationPrincipal Jwt j) { return Map.of("gamification", enabled(uid(j))); }
    @PutMapping("/me/settings") Map<String, Object> save(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); boolean on = Boolean.TRUE.equals(b.get("gamification"));
        jdbc.sql("insert into user_settings(user_id, gamification) values (?,?) on conflict (user_id) do update set gamification = excluded.gamification, updated_at = now()").param(u).param(on).update();
        return Map.of("gamification", on); }
    private boolean enabled(UUID u) { return jdbc.sql("select gamification from user_settings where user_id = ?").param(u).query(Boolean.class).optional().orElse(false); }

    private long n(String sql, Object... p) { var s = jdbc.sql(sql); for (Object o : p) s = s.param(o); return s.query(Long.class).single(); }

    @GetMapping("/workspaces/{ws}/progress")
    Map<String, Object> progress(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        if (!enabled(u)) return Map.of("enabled", false);
        long tasks = n("select count(*) from tasks where workspace_id = ? and status = 'done' and deleted_at is null", ws);
        long habitDays = n("select count(*) from habit_logs l join habits h on h.id = l.habit_id where h.user_id = ? and h.workspace_id = ?", u, ws);
        long focusMin = n("select coalesce(sum(extract(epoch from (ended_at - started_at)) / 60),0)::bigint from focus_sessions where user_id = ? and workspace_id = ? and status = 'completed'", u, ws);
        long routines = n("select count(*) from routine_runs r join routines x on x.id = r.routine_id where r.user_id = ? and x.workspace_id = ? and r.finished_at is not null", u, ws);
        long journalDays = n("select count(distinct entry_date) from journal_entries where user_id = ? and workspace_id = ?", u, ws);
        long goalsDone = n("select count(*) from goals where workspace_id = ? and status = 'achieved'", ws);
        long projectsDone = n("select count(*) from projects where workspace_id = ? and status = 'completed'", ws);
        long milestones = n("select (select count(*) from project_milestones m join projects p on p.id = m.project_id where p.workspace_id = ? and m.done_at is not null) + (select count(*) from goal_milestones m join goals g on g.id = m.goal_id where g.workspace_id = ? and m.done_at is not null)", ws, ws);
        long xp = tasks * 10 + habitDays * 5 + focusMin / 5 + routines * 15 + journalDays * 5 + goalsDone * 100 + projectsDone * 100 + milestones * 20;
        int level = (int) Math.floor(Math.sqrt(xp / 100.0)) + 1; long cur = (long) (100 * Math.pow(level - 1, 2)), next = (long) (100 * Math.pow(level, 2));
        long spent = n("select coalesce(sum(cost),0) from reward_claims where user_id = ?", u);
        long bestDay = n("select coalesce(max(c),0) from (select count(*) c from tasks where workspace_id = ? and completed_at is not null group by completed_at::date) x", ws);
        long longestFocus = n("select coalesce(max(extract(epoch from (ended_at - started_at)) / 60),0)::bigint from focus_sessions where user_id = ? and workspace_id = ? and status = 'completed'", u, ws);
        long loggingRun = n("""
            select coalesce(max(c),0) from (select count(*) c from (select log_date, log_date - (row_number() over (order by log_date))::int g from (select distinct l.log_date from habit_logs l join habits h on h.id = l.habit_id where h.user_id = ? and h.workspace_id = ?) d) x group by g) y""", u, ws);
        List<Map<String, Object>> ach = new ArrayList<>();
        a(ach, "first_task", "First task done", tasks, 1); a(ach, "tasks_100", "100 tasks done", tasks, 100); a(ach, "tasks_1000", "1,000 tasks done", tasks, 1000);
        a(ach, "habit_week", "7 days in a row of habit check-ins", loggingRun, 7); a(ach, "habit_month", "30 days in a row of habit check-ins", loggingRun, 30);
        a(ach, "focus_10h", "10 hours of focus", focusMin / 60, 10); a(ach, "focus_100h", "100 hours of focus", focusMin / 60, 100);
        a(ach, "journal_30", "Journaled on 30 different days", journalDays, 30); a(ach, "routine_10", "Completed 10 routine runs", routines, 10); a(ach, "goal_first", "First goal achieved", goalsDone, 1); a(ach, "project_first", "First project completed", projectsDone, 1);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("enabled", true); out.put("xp", xp); out.put("level", level); out.put("levelStartXp", cur); out.put("nextLevelXp", next); out.put("points", xp - spent); out.put("spent", spent); out.put("achievements", ach);
        out.put("records", List.<Map<String, Object>>of(Map.<String, Object>of("name", "Most tasks finished in a day", "value", bestDay), Map.<String, Object>of("name", "Longest focus session (min)", "value", longestFocus), Map.<String, Object>of("name", "Longest run of habit check-in days", "value", loggingRun)));
        out.put("rewards", Crud.rows(jdbc.sql("select id, name, cost from rewards where user_id = ? and workspace_id = ? and archived_at is null order by cost").param(u).param(ws).query().listOfRows()));
        out.put("claims", Crud.rows(jdbc.sql("select c.id, r.name, c.cost, c.claimed_at from reward_claims c join rewards r on r.id = c.reward_id where c.user_id = ? and r.workspace_id = ? order by c.claimed_at desc limit 20").param(u).param(ws).query().listOfRows()));
        return out;
    }
    private static void a(List<Map<String, Object>> l, String id, String name, long value, long goal) { l.add(Map.of("id", id, "name", name, "progress", Math.min(value, goal), "goal", goal, "unlocked", value >= goal)); }

    @PostMapping("/workspaces/{ws}/rewards") Map<String, Object> addReward(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); return Map.of("id", Crud.insert(jdbc, "rewards", Map.of("user_id", u, "workspace_id", ws), List.of("name:text", "cost:int"), b, "name", "cost")); }
    @DeleteMapping("/workspaces/{ws}/rewards/{id}") void delReward(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); jdbc.sql("update rewards set archived_at = now() where id = ? and user_id = ? and workspace_id = ?").param(id).param(u).param(ws).update(); }

    @PostMapping("/workspaces/{ws}/rewards/{id}/claim")
    @Transactional
    Map<String, Object> claim(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        jdbc.sql("insert into user_settings(user_id) values (?) on conflict (user_id) do nothing").param(u).update();
        jdbc.sql("select user_id from user_settings where user_id = ? for update").param(u).query().listOfRows();   // serialise concurrent claims per user
        var cost = jdbc.sql("select cost from rewards where id = ? and user_id = ? and workspace_id = ? and archived_at is null").param(id).param(u).param(ws).query(Integer.class).optional().orElseThrow(() -> ApiException.notFound("Reward"));
        var p = progress(j, ws); if (!Boolean.TRUE.equals(p.get("enabled"))) throw ApiException.conflict("Turn on progress tracking first");
        if (((Number) p.get("points")).longValue() < cost) throw new ApiException(HttpStatus.CONFLICT, "Not enough points yet");
        jdbc.sql("insert into reward_claims(reward_id, user_id, cost) values (?,?,?)").param(id).param(u).param(cost).update();
        return Map.of("points", ((Number) p.get("points")).longValue() - cost);
    }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
