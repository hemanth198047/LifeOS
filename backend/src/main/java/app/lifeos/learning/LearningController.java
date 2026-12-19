package app.lifeos.learning;

import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Personal learning: resources, skills, study sessions, flashcards with spaced repetition (SM-2), reports. Private to the user. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/learning")
public class LearningController extends ResourceController {
    private final UserZone zones;
    private final Map<String, Res> R = Map.of(
        "items", Res.of("learning_items", "kind:text", "title:text", "author:text", "url:text", "status:text", "progress:int", "highlights:text", "notes:text", "exam_date:date").personal().required("title").filters("kind", "status").search("title", "author", "notes", "highlights").order("created_at desc").build(),
        "skills", Res.of("skills", "name:text", "level:smallint", "target_level:smallint", "roadmap:text").personal().required("name").order("name").build(),
        "sessions", Res.of("study_sessions", "item_id:uuid", "skill_id:uuid", "on_date:date", "minutes:int", "note:text").personal().required("onDate", "minutes").filters("item_id", "skill_id").order("on_date desc, id").refs("item_id", "learning_items", "skill_id", "skills").build(),
        "decks", Res.of("decks", "name:text").personal().required("name").order("name").build(),
        "cards", Res.of("cards", "deck_id:uuid", "front:text", "back:text").personal().required("deckId", "front", "back").filters("deck_id").order("due_on, created_at").refs("deck_id", "decks").build());
    public LearningController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { super(jdbc, workspaces); this.zones = zones; }
    @Override protected Map<String, Res> resources() { return R; }

    @GetMapping("/{res}") List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestParam Map<String, String> q) { return doList(j, ws, res, q); }
    @PostMapping("/{res}") Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestBody Map<String, Object> b) { return doCreate(j, ws, res, b); }
    @PatchMapping("/{res}/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id, @RequestBody Map<String, Object> b) { doPatch(j, ws, res, id, b); }
    @DeleteMapping("/{res}/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id) { doDelete(j, ws, res, id); }

    @GetMapping("/cards/due")
    List<Map<String, Object>> due(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) UUID deckId, @RequestParam(defaultValue = "50") int limit) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        return Crud.rows(jdbc.sql("select id, deck_id, front, back, due_on, reps from cards where user_id = ? and workspace_id = ? and due_on <= ? and (?::uuid is null or deck_id = ?) order by due_on, created_at limit ?")
            .param(u).param(ws).param(zones.today(u)).param(deckId).param(deckId).param(Math.max(1, Math.min(limit, 200))).query().listOfRows());
    }

    /** SM-2 review. grade: again | hard | good | easy. */
    @PostMapping("/cards/{id}/review")
    @Transactional
    Map<String, Object> review(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, String> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        int q = switch (String.valueOf(b.get("grade"))) { case "again" -> 0; case "hard" -> 3; case "good" -> 4; case "easy" -> 5; default -> throw new ApiException(HttpStatus.BAD_REQUEST, "grade must be again, hard, good or easy"); };
        var c = jdbc.sql("select interval_days, ease, reps, lapses from cards where id = ? and workspace_id = ? and user_id = ? for update").param(id).param(ws).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Card"));
        int interval = (Integer) c.get("interval_days"), reps = (Integer) c.get("reps"), lapses = (Integer) c.get("lapses"); double ease = ((java.math.BigDecimal) c.get("ease")).doubleValue();
        if (q < 3) { reps = 0; interval = 1; lapses++; }
        else { reps++; interval = reps == 1 ? 1 : reps == 2 ? 6 : (int) Math.max(interval + 1, Math.round(interval * ease)); if (q == 3) interval = Math.max(1, (int) Math.round(interval * 0.8)); if (q == 5) interval = (int) Math.round(interval * 1.3); }
        ease = Math.max(1.3, ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)); LocalDate dueOn = zones.today(u).plusDays(interval);
        jdbc.sql("update cards set interval_days = ?, ease = ?, reps = ?, lapses = ?, due_on = ? where id = ?").param(interval).param(Math.round(ease * 100) / 100.0).param(reps).param(lapses).param(dueOn).param(id).update();
        return Map.of("dueOn", dueOn, "intervalDays", interval);
    }

    /** Minutes per day / per resource / per skill, and the current run of consecutive study days. */
    @GetMapping("/report")
    Map<String, Object> report(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate end = to != null ? to : zones.today(u), start = from != null ? from : end.minusDays(29);
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("perDay", Crud.rows(jdbc.sql("select on_date as day, sum(minutes)::int minutes from study_sessions where user_id = ? and workspace_id = ? and on_date between ? and ? group by 1 order by 1").param(u).param(ws).param(start).param(end).query().listOfRows()));
        o.put("perItem", Crud.rows(jdbc.sql("select coalesce(i.title, 'No resource') title, sum(s.minutes)::int minutes from study_sessions s left join learning_items i on i.id = s.item_id where s.user_id = ? and s.workspace_id = ? and s.on_date between ? and ? group by 1 order by 2 desc").param(u).param(ws).param(start).param(end).query().listOfRows()));
        o.put("perSkill", Crud.rows(jdbc.sql("select coalesce(k.name, 'No skill') name, sum(s.minutes)::int minutes from study_sessions s left join skills k on k.id = s.skill_id where s.user_id = ? and s.workspace_id = ? and s.on_date between ? and ? group by 1 order by 2 desc").param(u).param(ws).param(start).param(end).query().listOfRows()));
        List<LocalDate> days = jdbc.sql("select distinct on_date from study_sessions where user_id = ? and workspace_id = ? and on_date <= ? order by 1 desc limit 400").param(u).param(ws).param(zones.today(u)).query((rs, n) -> rs.getDate(1).toLocalDate()).list();
        LocalDate t = zones.today(u); int streak = 0; LocalDate cur = days.contains(t) ? t : t.minusDays(1); while (days.contains(cur)) { streak++; cur = cur.minusDays(1); }
        o.put("streakDays", streak); o.put("cardsDue", jdbc.sql("select count(*) from cards where user_id = ? and workspace_id = ? and due_on <= ?").param(u).param(ws).param(t).query(Long.class).single());
        return o;
    }

    /** Turn a learning resource into a study plan: N tasks spaced by a few days, each with an estimate. */
    @PostMapping("/items/{id}/plan")
    @Transactional
    Map<String, Object> plan(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String title = jdbc.sql("select title from learning_items where id = ? and workspace_id = ? and user_id = ?").param(id).param(ws).param(u).query(String.class).optional().orElseThrow(() -> ApiException.notFound("Resource"));
        int sessions = num(b.get("sessions"), 6, 1, 60), minutes = num(b.get("minutes"), 45, 5, 480), every = num(b.get("everyDays"), 3, 1, 30);
        LocalDate d = b.get("startDate") == null ? zones.today(u).plusDays(1) : LocalDate.parse(b.get("startDate").toString());
        for (int i = 1; i <= sessions; i++) jdbc.sql("insert into tasks(workspace_id, title, due_date, estimate_minutes, created_by) values (?,?,?,?,?)").param(ws).param("Study: " + title + " (" + i + "/" + sessions + ")").param(d.plusDays((long) (i - 1) * every)).param(minutes).param(u).update();
        return Map.of("tasksCreated", sessions);
    }
    private static int num(Object o, int def, int min, int max) { try { return o == null ? def : Math.max(min, Math.min(max, Integer.parseInt(o.toString()))); } catch (Exception e) { return def; } }
}
