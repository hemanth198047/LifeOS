package app.lifeos.template;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.workspace.WorkspaceService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.InputStream;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Template library: built-in catalogue (resource file) + user templates. "Use" instantiates the template as real records. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/templates")
public class TemplateController {
    private static final Set<String> KINDS = Set.of("note", "project", "routine", "habit", "goal", "journal", "review");
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final ObjectMapper mapper = new ObjectMapper();
    private final List<Map<String, Object>> builtin;
    @SuppressWarnings("unchecked")
    public TemplateController(JdbcClient jdbc, WorkspaceService workspaces) throws Exception {
        this.jdbc = jdbc; this.workspaces = workspaces;
        try (InputStream in = getClass().getResourceAsStream("/templates/builtin.json")) { builtin = mapper.readValue(in, List.class); }
    }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) String kind) {
        workspaces.requireRole(ws, uid(j), "viewer"); List<Map<String, Object>> out = new ArrayList<>();
        for (var t : builtin) if (kind == null || kind.equals(t.get("kind"))) { var m = new LinkedHashMap<>(t); m.put("id", "builtin:" + t.get("id")); m.put("builtin", true); out.add(m); }
        for (var r : jdbc.sql("select id, kind, name, description, payload::text payload from custom_templates where workspace_id = ? and (?::text is null or kind = ?) order by name").param(ws).param(kind).param(kind).query().listOfRows()) {
            var m = new LinkedHashMap<String, Object>(); m.put("id", r.get("id").toString()); m.put("kind", r.get("kind")); m.put("name", r.get("name")); m.put("description", r.get("description")); m.put("builtin", false); m.put("payload", parse((String) r.get("payload"))); out.add(m); }
        return out;
    }

    @PostMapping
    Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) throws Exception {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String kind = String.valueOf(b.get("kind")); if (!KINDS.contains(kind)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown template kind");
        if (!(b.get("payload") instanceof Map)) throw new ApiException(HttpStatus.BAD_REQUEST, "payload must be an object");
        String json = mapper.writeValueAsString(b.get("payload")); if (json.length() > 200_000) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Template too large");
        UUID id = jdbc.sql("insert into custom_templates(workspace_id, kind, name, description, payload, created_by) values (?,?,?,?,cast(? as jsonb),?) returning id").param(ws).param(kind)
            .param(Objects.requireNonNull(b.get("name"), "name").toString()).param(b.get("description")).param(json).param(u).query(UUID.class).single();
        return Map.of("id", id); }
    @DeleteMapping("/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "member"); jdbc.sql("delete from custom_templates where id = ? and workspace_id = ?").param(id).param(ws).update(); }

    /** Instantiate. note/project/routine/habit/goal create records; journal/review return the payload for the client to prefill. */
    @PostMapping("/use")
    @Transactional
    Map<String, Object> use(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam String id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String kind; Map<String, Object> p;
        if (id.startsWith("builtin:")) { var t = builtin.stream().filter(x -> id.equals("builtin:" + x.get("id"))).findFirst().orElseThrow(() -> ApiException.notFound("Template")); kind = (String) t.get("kind"); p = cast(t.get("payload")); }
        else { var r = jdbc.sql("select kind, payload::text payload from custom_templates where id = cast(? as uuid) and workspace_id = ?").param(id).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Template")); kind = (String) r.get("kind"); p = cast(parse((String) r.get("payload"))); }
        switch (kind) {
            case "note": { String body = app.lifeos.note.NoteHtml.clean(str(p.get("body"))); UUID n = jdbc.sql("insert into notes(workspace_id, created_by, title, kind, body, body_text) values (?,?,?,?,?,?) returning id").param(ws).param(u).param(str(p.get("title"))).param(p.get("noteKind") == null ? "note" : p.get("noteKind")).param(body).param(org.jsoup.Jsoup.parse(body).text()).query(UUID.class).single(); return Map.of("kind", kind, "id", n); }
            case "project": {
                UUID pr = jdbc.sql("insert into projects(workspace_id, name, objectives, created_by) values (?,?,?,?) returning id").param(ws).param(str(p.get("name"))).param(p.get("objectives")).param(u).query(UUID.class).single(); int i = 0;
                for (Object m : list(p.get("milestones"))) jdbc.sql("insert into project_milestones(project_id, title, sort_order) values (?,?,?)").param(pr).param(str(m)).param(i++).update();
                for (Object t : list(p.get("tasks"))) { UUID tk = jdbc.sql("insert into tasks(workspace_id, title, created_by) values (?,?,?) returning id").param(ws).param(str(t)).param(u).query(UUID.class).single(); jdbc.sql("insert into project_tasks(project_id, task_id) values (?,?)").param(pr).param(tk).update(); }
                return Map.of("kind", kind, "id", pr); }
            case "routine": {
                UUID r = jdbc.sql("insert into routines(workspace_id, user_id, name) values (?,?,?) returning id").param(ws).param(u).param(str(p.get("name"))).query(UUID.class).single(); int i = 0;
                for (Object o : list(p.get("steps"))) { Map<String, Object> s = cast(o); List<?> cl = list(s.get("checklist")); jdbc.sql("insert into routine_steps(routine_id, title, minutes, optional, checklist, sort_order) values (?,?,cast(? as int),?,?,?)").param(r).param(str(s.get("title")))
                    .param(s.get("minutes") == null ? null : s.get("minutes").toString()).param(Boolean.TRUE.equals(s.get("optional"))).param(cl.stream().map(String::valueOf).toArray(String[]::new)).param(i++).update(); }
                return Map.of("kind", kind, "id", r); }
            case "habit": { UUID last = null; for (Object o : list(p.get("habits"))) { Map<String, Object> h = cast(o); last = Crud.insert(jdbc, "habits", Map.of("workspace_id", ws, "user_id", u), List.of("name:text", "measure:text", "target:numeric", "unit:text", "period:text", "times_per_period:int"), h, "name"); } return Map.of("kind", kind, "id", String.valueOf(last)); }
            case "goal": {
                UUID g = Crud.insert(jdbc, "goals", Map.of("workspace_id", ws), List.of("title:text", "horizon:text", "purpose:text"), p, "title");
                for (Object m : list(p.get("milestones"))) jdbc.sql("insert into goal_milestones(goal_id, title) values (?,?)").param(g).param(str(m)).update();
                return Map.of("kind", kind, "id", g); }
            default: return Map.of("kind", kind, "payload", p);
        }
    }

    private Object parse(String json) { try { return mapper.readValue(json, Object.class); } catch (Exception e) { return Map.of(); } }
    @SuppressWarnings("unchecked") private static Map<String, Object> cast(Object o) { return o instanceof Map ? (Map<String, Object>) o : new HashMap<>(); }
    private static List<?> list(Object o) { return o instanceof List<?> l ? l : List.of(); }
    private static String str(Object o) { return o == null ? "" : o.toString(); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
