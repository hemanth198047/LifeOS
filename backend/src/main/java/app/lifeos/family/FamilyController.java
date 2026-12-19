package app.lifeos.family;

import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * Household organisation. Family members are plain records (not app users), so nothing here exposes anyone's personal modules:
 * journals, finance, documents, contacts, learning and career are always scoped to their owner and never read by this module (ADR-019).
 * Calendar, tasks and goals for the household reuse the shared-workspace versions of those modules.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/family")
public class FamilyController extends ResourceController {
    private final UserZone zones;
    private final Map<String, Res> R = Map.of(
        "members", Res.of("family_members", "name:text", "relation:text", "birthday:date", "color:text", "phone:text", "notes:text", "emergency:boolean").required("name").order("name").build(),
        "chores", Res.of("chores", "title:text", "assignee_id:uuid", "every_days:int", "next_due:date", "notes:text", "rotation:uuid[]").archivable().required("title").order("next_due nulls last, title").refs("assignee_id", "family_members").build(),
        "shopping-lists", Res.of("shopping_lists", "name:text", "kind:text").archivable().required("name").order("created_at").build(),
        "shopping-items", Res.of("shopping_items", "list_id:uuid", "name:text", "quantity:text", "category:text", "checked:boolean").required("list_id", "name").filters("list_id").order("checked, category nulls last, created_at").refs("list_id", "shopping_lists").build(),
        "recipes", Res.of("recipes", "title:text", "servings:int", "ingredients:text", "steps:text", "source_url:text", "tags:text[]").required("title").search("title", "ingredients").order("title").build(),
        "meals", Res.of("meal_plan", "meal_date:date", "slot:text", "title:text", "recipe_id:uuid").required("mealDate", "title").order("meal_date, slot").refs("recipe_id", "recipes").build(),
        "maintenance", Res.of("maintenance_items", "kind:text", "name:text", "every_days:int", "last_done:date", "next_due:date", "warranty_until:date", "vendor:text", "notes:text").archivable().required("name").filters("kind").order("next_due nulls last, name").build(),
        "notes", Res.of("family_notes", "kind:text", "title:text", "note_date:date", "member_id:uuid", "body:text").required("title").filters("kind").order("note_date desc nulls last, created_at desc").refs("member_id", "family_members").build());
    public FamilyController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { super(jdbc, workspaces); this.zones = zones; }
    @Override protected Map<String, Res> resources() { return R; }

    @GetMapping("/{res}") List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestParam Map<String, String> q) { return doList(j, ws, res, q); }
    @PostMapping("/{res}") Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestBody Map<String, Object> b) { return doCreate(j, ws, res, b); }
    @PatchMapping("/{res}/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id, @RequestBody Map<String, Object> b) { doPatch(j, ws, res, id, b); }
    @DeleteMapping("/{res}/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id) { doDelete(j, ws, res, id); }

    /** Complete a chore: logs it, schedules the next occurrence from the completion date and rotates to the next person if a rotation is set. */
    @PostMapping("/chores/{id}/done")
    @Transactional
    Map<String, Object> done(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); LocalDate today = zones.today(u);
        var c = jdbc.sql("select every_days, assignee_id, rotation from chores where id = ? and workspace_id = ? and archived_at is null for update").param(id).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Chore"));
        UUID by = (UUID) c.get("assignee_id");
        jdbc.sql("insert into chore_logs(chore_id, done_on, done_by) values (?,?,?)").param(id).param(today).param(by).update();
        Integer every = (Integer) c.get("every_days"); UUID next = by;
        try { Object[] rot = (Object[]) ((java.sql.Array) c.get("rotation")).getArray(); if (rot.length > 0) { int i = Arrays.asList(rot).indexOf(by); next = (UUID) rot[(i + 1) % rot.length]; } } catch (Exception ignored) { }
        jdbc.sql("update chores set last_done = ?, next_due = case when ?::int is null then null else ?::date + ?::int end, assignee_id = ?, archived_at = case when ?::int is null then now() end where id = ?")
            .param(today).param(every).param(today).param(every).param(next).param(every).param(id).update();
        return Map.of("nextDue", every == null ? "" : today.plusDays(every).toString(), "assigneeId", String.valueOf(next));
    }

    /** Mark a maintenance item done: sets last_done and the next due date. */
    @PostMapping("/maintenance/{id}/done")
    void maintenanceDone(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); LocalDate t = zones.today(u);
        if (jdbc.sql("update maintenance_items set last_done = ?, next_due = case when every_days is null then null else ?::date + every_days end where id = ? and workspace_id = ?").param(t).param(t).param(id).param(ws).update() == 0) throw ApiException.notFound("Item");
    }

    @DeleteMapping("/shopping-lists/{id}/checked")
    void clearChecked(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) { workspaces.requireRole(ws, uid(j), "member"); jdbc.sql("delete from shopping_items where list_id = ? and workspace_id = ? and checked").param(id).param(ws).update(); }

    /** Add each ingredient line of a recipe (or the meal's recipe) to a list. */
    @PostMapping("/recipes/{id}/to-list")
    @Transactional
    Map<String, Object> toList(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam UUID listId) {
        workspaces.requireRole(ws, uid(j), "member");
        if (jdbc.sql("select count(*) from shopping_lists where id = ? and workspace_id = ?").param(listId).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("List");
        String ing = jdbc.sql("select coalesce(ingredients,'') from recipes where id = ? and workspace_id = ?").param(id).param(ws).query(String.class).optional().orElseThrow(() -> ApiException.notFound("Recipe"));
        int n = 0; for (String line : ing.split("\\R")) { String t = line.trim(); if (t.isEmpty() || t.length() > 200) continue; jdbc.sql("insert into shopping_items(workspace_id, list_id, name) values (?,?,?)").param(ws).param(listId).param(t).update(); n++; }
        return Map.of("added", n);
    }

    /** What needs attention in the next N days: chores, maintenance, warranties, birthdays. */
    @GetMapping("/upcoming")
    Map<String, Object> upcoming(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "30") int days) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate t = zones.today(u), to = t.plusDays(Math.max(1, Math.min(days, 365)));
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("chores", Crud.rows(jdbc.sql("select id, title, next_due, assignee_id from chores where workspace_id = ? and archived_at is null and next_due <= ? order by next_due").param(ws).param(to).query().listOfRows()));
        o.put("maintenance", Crud.rows(jdbc.sql("select id, kind, name, next_due from maintenance_items where workspace_id = ? and archived_at is null and next_due <= ? order by next_due").param(ws).param(to).query().listOfRows()));
        o.put("warranties", Crud.rows(jdbc.sql("select id, name, warranty_until from maintenance_items where workspace_id = ? and archived_at is null and warranty_until between ? and ? order by warranty_until").param(ws).param(t).param(to).query().listOfRows()));
        o.put("birthdays", Crud.rows(jdbc.sql("""
            select id, name, birthday from (select id, name, birthday, make_date(extract(year from ?::date)::int, extract(month from birthday)::int, least(extract(day from birthday)::int, 28)) this_year from family_members where workspace_id = ? and birthday is not null) x
            where this_year between ? and ? order by this_year""").param(t).param(ws).param(t).param(to).query().listOfRows()));
        return o;
    }
}
