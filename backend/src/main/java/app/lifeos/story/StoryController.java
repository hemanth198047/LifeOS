package app.lifeos.story;

import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * The story layer (ADR-020). Any record can be linked to any other, and the Story of a record is returned grouped by
 * Who, What, When, Where, Why and How. Existing structure (project membership, goal links, due dates) is included automatically.
 * Privacy: links that touch personal data (contacts, documents, habits, learning, career, finance) are visible to their creator only,
 * and a personal record can only be linked by its owner.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}")
public class StoryController extends ResourceController {
    /** type -> table, label column, extra where-clause, personal?, date column (the "when" of the record itself). */
    record T(String table, String label, String where, boolean personal, String date) {}
    static final Map<String, T> TYPES = new LinkedHashMap<>();
    static {
        TYPES.put("task", new T("tasks", "title", "deleted_at is null", false, "due_date"));
        TYPES.put("project", new T("projects", "name", "archived_at is null", false, "target_date"));
        TYPES.put("goal", new T("goals", "title", "true", false, "target_date"));
        TYPES.put("note", new T("notes", "title", "archived_at is null", false, "note_date"));
        TYPES.put("event", new T("events", "title", "deleted_at is null", false, "coalesce(start_date, start_at::date)"));
        TYPES.put("place", new T("places", "name", "true", false, null));
        TYPES.put("trip", new T("trips", "name", "true", false, "start_date"));
        TYPES.put("family_member", new T("family_members", "name", "true", false, "birthday"));
        TYPES.put("maintenance", new T("maintenance_items", "name", "archived_at is null", false, "next_due"));
        TYPES.put("vision", new T("vision_items", "title", "true", false, null));
        TYPES.put("routine", new T("routines", "name", "archived_at is null", true, null));
        TYPES.put("habit", new T("habits", "name", "archived_at is null", true, null));
        TYPES.put("contact", new T("contacts", "name", "archived_at is null", true, "birthday"));
        TYPES.put("fin_goal", new T("fin_goals", "name", "true", true, "target_date"));
        TYPES.put("document", new T("documents", "title", "archived_at is null", true, "expires_on"));
        TYPES.put("learning_item", new T("learning_items", "title", "true", true, "exam_date"));
        TYPES.put("career_record", new T("career_records", "title", "true", true, "coalesce(due_date, on_date)"));
    }
    static final Map<String, String> DEFAULT_ROLE = Map.ofEntries(Map.entry("contact", "who"), Map.entry("family_member", "who"), Map.entry("place", "where"), Map.entry("goal", "why"), Map.entry("vision", "why"),
        Map.entry("project", "how"), Map.entry("routine", "how"), Map.entry("habit", "how"), Map.entry("event", "when"), Map.entry("trip", "when"), Map.entry("task", "what"), Map.entry("note", "related"));
    private final Map<String, Res> R = Map.of("places", Res.of("places", "name:text", "kind:text", "address:text", "notes:text").required("name").search("name", "address").order("name").build());
    private final UserZone zones;
    public StoryController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { super(jdbc, workspaces); this.zones = zones; }
    @Override protected Map<String, Res> resources() { return R; }

    @GetMapping("/places") List<Map<String, Object>> places(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam Map<String, String> q) { return doList(j, ws, "places", q); }
    @PostMapping("/places") Map<String, Object> addPlace(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) { return doCreate(j, ws, "places", b); }
    @PatchMapping("/places/{id}") void patchPlace(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) { doPatch(j, ws, "places", id, b); }
    @DeleteMapping("/places/{id}")
    void delPlace(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        doDelete(j, ws, "places", id); jdbc.sql("delete from entity_links where workspace_id = ? and ((from_type = 'place' and from_id = ?) or (to_type = 'place' and to_id = ?))").param(ws).param(id).param(id).update(); }

    @GetMapping("/link-types") List<Map<String, Object>> types() { return TYPES.entrySet().stream().map(e -> Map.<String, Object>of("type", e.getKey(), "personal", e.getValue().personal(), "defaultRole", DEFAULT_ROLE.getOrDefault(e.getKey(), "related"))).toList(); }

    public static boolean known(String type) { return TYPES.containsKey(type); }
    public static boolean personal(String type) { return TYPES.containsKey(type) && TYPES.get(type).personal(); }

    /** Title (and its own date) of a record the caller may see, or empty. Personal records are visible to their owner only. */
    public Optional<Map<String, Object>> describe(UUID ws, UUID user, String type, UUID id) {
        T t = TYPES.get(type); if (t == null) return Optional.empty();
        String sql = "select id, " + t.label() + " as title" + (t.date() != null ? ", (" + t.date() + ")::date as on_date" : ", null::date as on_date") + " from " + t.table() + " where id = ? and workspace_id = ? and " + t.where() + (t.personal() ? " and user_id = ?" : "");
        var st = jdbc.sql(sql).param(id).param(ws); if (t.personal()) st = st.param(user);
        return Crud.rows(st.query().listOfRows()).stream().findFirst();
    }

    @PostMapping("/links")
    Map<String, Object> link(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, String> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String ft = b.get("fromType"), tt = b.get("toType"); UUID fid, tid;
        try { fid = UUID.fromString(b.get("fromId")); tid = UUID.fromString(b.get("toId")); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "fromId and toId must be ids"); }
        if (!TYPES.containsKey(ft) || !TYPES.containsKey(tt)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown record type");
        if (describe(ws, u, ft, fid).isEmpty() || describe(ws, u, tt, tid).isEmpty()) throw ApiException.notFound("Record");
        String role = b.getOrDefault("role", DEFAULT_ROLE.getOrDefault(tt, "related")); if (!List.of("who", "what", "when", "where", "why", "how", "related").contains(role)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown role");
        boolean priv = TYPES.get(ft).personal() || TYPES.get(tt).personal(); String note = b.get("note"); if (note != null && note.length() > 500) throw new ApiException(HttpStatus.BAD_REQUEST, "Note too long");
        return Map.of("id", jdbc.sql("insert into entity_links(workspace_id, created_by, from_type, from_id, to_type, to_id, role, note, private) values (?,?,?,?,?,?,?,?,?) on conflict (workspace_id, created_by, from_type, from_id, to_type, to_id, role) do update set note = excluded.note returning id")
            .param(ws).param(u).param(ft).param(fid).param(tt).param(tid).param(role).param(note).param(priv).query(UUID.class).single());
    }
    @DeleteMapping("/links/{id}") void unlink(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        // creators can remove their links; workspace admins can remove shared (non-private) ones
        boolean admin; try { workspaces.requireRole(ws, u, "admin"); admin = true; } catch (ApiException e) { admin = false; }
        if (jdbc.sql("delete from entity_links where id = ? and workspace_id = ? and (created_by = ? or (? and not private))").param(id).param(ws).param(u).param(admin).update() == 0) throw ApiException.notFound("Link"); }

    /** The Story of one record: who, what, when, where, why, how, related. Links are followed in both directions (the reverse of "A is why for B" shows B as "what" for A). */
    @GetMapping("/story/{type}/{id}")
    Map<String, Object> story(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String type, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        var self = describe(ws, u, type, id).orElseThrow(() -> ApiException.notFound("Record"));
        Map<String, List<Map<String, Object>>> f = new LinkedHashMap<>(); for (String k : List.of("who", "what", "when", "where", "why", "how", "related")) f.put(k, new ArrayList<>());
        Set<String> seen = new HashSet<>();
        // 1) explicit links
        for (var r : jdbc.sql("select id, from_type, from_id, to_type, to_id, role, note, created_by from entity_links where workspace_id = ? and ((from_type = ? and from_id = ?) or (to_type = ? and to_id = ?)) and (not private or created_by = ?) order by created_at")
            .param(ws).param(type).param(id).param(type).param(id).param(u).query().listOfRows()) {
            boolean out = type.equals(r.get("from_type")) && id.equals(r.get("from_id")); String ot = (String) (out ? r.get("to_type") : r.get("from_type")); UUID oid = (UUID) (out ? r.get("to_id") : r.get("from_id"));
            String role = out ? (String) r.get("role") : reverse((String) r.get("role"));
            var d = describe(ws, u, ot, oid); if (d.isEmpty()) continue;
            add(f, seen, role, ot, d.get(), (UUID) r.get("id"), (String) r.get("note"), "link");
        }
        // 2) structure that already exists in the app
        derived(f, seen, ws, u, type, id);
        // 3) the record's own date is its "when"
        if (self.get("onDate") != null) f.get("when").add(0, new LinkedHashMap<>(Map.of("type", "date", "id", "self", "title", String.valueOf(self.get("onDate")), "date", self.get("onDate"), "source", "record")));
        Map<String, Object> out = new LinkedHashMap<>(); out.put("record", Map.of("type", type, "id", id, "title", self.get("title"))); out.put("story", f);
        out.put("missing", f.entrySet().stream().filter(e -> e.getValue().isEmpty() && !e.getKey().equals("related")).map(Map.Entry::getKey).toList());
        return out;
    }
    private static String reverse(String role) { return switch (role) { case "why" -> "what"; case "how" -> "what"; case "what" -> "why"; default -> role; }; }  // if A has B as its why, then B has A as what
    private void add(Map<String, List<Map<String, Object>>> f, Set<String> seen, String role, String type, Map<String, Object> d, UUID linkId, String note, String source) {
        if (!seen.add(type + ":" + d.get("id") + ":" + role)) return;
        Map<String, Object> m = new LinkedHashMap<>(); m.put("type", type); m.put("id", d.get("id")); m.put("title", d.get("title")); m.put("date", d.get("onDate")); m.put("linkId", linkId); m.put("note", note); m.put("source", source);
        f.get(role).add(m);
    }
    private void derived(Map<String, List<Map<String, Object>>> f, Set<String> seen, UUID ws, UUID u, String type, UUID id) {
        switch (type) {
            case "task" -> {
                for (var r : jdbc.sql("select p.id, p.name title, p.target_date on_date from project_tasks pt join projects p on p.id = pt.project_id where pt.task_id = ? and p.workspace_id = ?").param(id).param(ws).query().listOfRows()) add(f, seen, "how", "project", Crud.rows(List.of(r)).get(0), null, null, "structure");
                for (var r : jdbc.sql("select g.id, g.title, g.target_date on_date from goal_links gl join goals g on g.id = gl.goal_id where gl.kind = 'task' and gl.ref_id = ? and g.workspace_id = ?").param(id).param(ws).query().listOfRows()) add(f, seen, "why", "goal", Crud.rows(List.of(r)).get(0), null, null, "structure");
            }
            case "project" -> {
                for (var r : jdbc.sql("select t.id, t.title, t.due_date on_date from project_tasks pt join tasks t on t.id = pt.task_id where pt.project_id = ? and t.workspace_id = ? and t.deleted_at is null and t.status not in ('done','cancelled') order by t.due_date nulls last limit 25").param(id).param(ws).query().listOfRows()) add(f, seen, "what", "task", Crud.rows(List.of(r)).get(0), null, null, "structure");
                for (var r : jdbc.sql("select g.id, g.title, g.target_date on_date from goal_links gl join goals g on g.id = gl.goal_id where gl.kind = 'project' and gl.ref_id = ? and g.workspace_id = ?").param(id).param(ws).query().listOfRows()) add(f, seen, "why", "goal", Crud.rows(List.of(r)).get(0), null, null, "structure");
            }
            case "goal" -> {
                for (var r : jdbc.sql("select gl.kind, gl.ref_id from goal_links gl where gl.goal_id = ?").param(id).query().listOfRows()) {
                    String k = (String) r.get("kind"); var d = describe(ws, u, k, (UUID) r.get("ref_id")); if (d.isPresent()) add(f, seen, k.equals("task") ? "what" : "how", k, d.get(), null, null, "structure"); }
                for (var r : jdbc.sql("select id, title, target_date on_date from goals where parent_id = ? and workspace_id = ?").param(id).param(ws).query().listOfRows()) add(f, seen, "how", "goal", Crud.rows(List.of(r)).get(0), null, null, "structure");
                for (var r : jdbc.sql("select g.id, g.title, g.target_date on_date from goals c join goals g on g.id = c.parent_id where c.id = ? and c.workspace_id = ?").param(id).param(ws).query().listOfRows()) add(f, seen, "why", "goal", Crud.rows(List.of(r)).get(0), null, null, "structure");
            }
            case "habit" -> { for (var r : jdbc.sql("select g.id, g.title, g.target_date on_date from goal_links gl join goals g on g.id = gl.goal_id where gl.kind = 'habit' and gl.ref_id = ? and g.workspace_id = ?").param(id).param(ws).query().listOfRows()) add(f, seen, "why", "goal", Crud.rows(List.of(r)).get(0), null, null, "structure"); }
            default -> { }
        }
    }

    /** Records that have no "why" (a goal, vision or purpose) or no "who": gentle prompts to complete the story. Uses only shared data. */
    @GetMapping("/story/gaps")
    Map<String, Object> gaps(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); Map<String, Object> o = new LinkedHashMap<>();
        o.put("tasksWithoutWhy", Crud.rows(jdbc.sql("""
            select t.id, t.title from tasks t where t.workspace_id = ? and t.deleted_at is null and t.status in ('todo','in_progress') and t.priority >= 2
              and not exists (select 1 from goal_links gl where gl.kind = 'task' and gl.ref_id = t.id)
              and not exists (select 1 from project_tasks pt where pt.task_id = t.id)
              and not exists (select 1 from entity_links l where l.workspace_id = t.workspace_id and l.role = 'why' and l.from_type = 'task' and l.from_id = t.id)
            order by t.priority desc, t.due_date nulls last limit 10""").param(ws).query().listOfRows()));
        o.put("projectsWithoutWhy", Crud.rows(jdbc.sql("""
            select p.id, p.name title from projects p where p.workspace_id = ? and p.archived_at is null and p.status in ('planning','active')
              and not exists (select 1 from goal_links gl where gl.kind = 'project' and gl.ref_id = p.id)
              and not exists (select 1 from entity_links l where l.workspace_id = p.workspace_id and l.role = 'why' and l.from_type = 'project' and l.from_id = p.id) limit 10""").param(ws).query().listOfRows()));
        return o;
    }
}
