package app.lifeos.note;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.common.UserZone;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.*;
import org.jsoup.Jsoup;
import org.jsoup.safety.Safelist;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Notes: rich text (sanitised HTML), markdown or plain text; folders, tags, [[backlinks]], links to tasks/goals/projects, version history, daily notes. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/notes")
public class NoteController {
    private static final Pattern WIKI = Pattern.compile("\\[\\[([^\\[\\]]{1,200})]]");
    private static final Safelist SAFE = Safelist.relaxed().removeTags("img").addEnforcedAttribute("a", "rel", "nofollow noopener noreferrer").addEnforcedAttribute("a", "target", "_blank");
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final UserZone zones;
    public NoteController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { this.jdbc = jdbc; this.workspaces = workspaces; this.zones = zones; }

    /** Server-side sanitising is the security boundary: stored HTML never contains scripts, event handlers, javascript: links or images. */
    public static String clean(String html) { return Jsoup.clean(html == null ? "" : html, "", SAFE, new org.jsoup.nodes.Document.OutputSettings().prettyPrint(false)); }
    static String text(String format, String body) { return "html".equals(format) ? Jsoup.parse(body).text() : body; }

    // ---------- folders ----------
    @GetMapping("/folders") List<Map<String, Object>> folders(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        workspaces.requireRole(ws, uid(j), "viewer"); return Crud.rows(jdbc.sql("select id, parent_id, name from note_folders where workspace_id = ? order by name").param(ws).query().listOfRows()); }
    @PostMapping("/folders") Map<String, Object> addFolder(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); folderParent(ws, null, b); return Map.of("id", Crud.insert(jdbc, "note_folders", Map.of("workspace_id", ws), List.of("name:text", "parent_id:uuid"), b, "name")); }
    @PatchMapping("/folders/{id}") void patchFolder(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); folderParent(ws, id, b);
        if (Crud.update(jdbc, "note_folders", "id = :id and workspace_id = :ws", Map.of("id", id, "ws", ws), List.of("name:text", "parent_id:uuid"), b, null) == 0) throw ApiException.notFound("Folder"); }
    @DeleteMapping("/folders/{id}") void delFolder(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "member"); jdbc.sql("delete from note_folders where id = ? and workspace_id = ?").param(id).param(ws).update(); }
    private void folderParent(UUID ws, UUID self, Map<String, Object> b) {
        Object p = b.get("parentId"); if (p == null || p.toString().isBlank()) return; UUID parent = UUID.fromString(p.toString());
        if (jdbc.sql("select count(*) from note_folders where id = ? and workspace_id = ?").param(parent).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Parent folder");
        if (self != null && (self.equals(parent) || jdbc.sql("with recursive up(id) as (select parent_id from note_folders where id = ? union select f.parent_id from note_folders f join up on f.id = up.id where f.parent_id is not null) select exists(select 1 from up where id = ?)")
            .param(parent).param(self).query(Boolean.class).single())) throw ApiException.conflict("A folder cannot be moved into itself");
    }

    // ---------- notes ----------
    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) UUID folder, @RequestParam(required = false) String tag, @RequestParam(required = false) String q,
                                   @RequestParam(defaultValue = "false") boolean archived, @RequestParam(defaultValue = "false") boolean pinned) {
        workspaces.requireRole(ws, uid(j), "viewer");
        StringBuilder sql = new StringBuilder("""
            select n.id, n.title, n.kind, n.format, n.pinned, n.locked, n.folder_id, n.note_date, n.updated_at, left(n.body_text, 160) snippet,
              (select coalesce(array_agg(t.name order by t.name), '{}') from note_tags nt join tags t on t.id = nt.tag_id where nt.note_id = n.id) tags
            from notes n where n.workspace_id = :ws and (n.archived_at is not null) = :arch""");
        Map<String, Object> p = new HashMap<>(Map.of("ws", ws, "arch", archived));
        if (folder != null) { sql.append(" and n.folder_id = :folder"); p.put("folder", folder); }
        if (pinned) sql.append(" and n.pinned");
        if (tag != null && !tag.isBlank()) { sql.append(" and exists (select 1 from note_tags nt join tags t on t.id = nt.tag_id where nt.note_id = n.id and lower(t.name) = lower(:tag))"); p.put("tag", tag); }
        if (q != null && !q.isBlank()) { sql.append(" and (n.search @@ websearch_to_tsquery('simple', :q) or n.title ilike :like)"); p.put("q", q); p.put("like", "%" + q.replace("%", "\\%") + "%"); }
        sql.append(" order by n.pinned desc, n.updated_at desc limit 300");
        var rows = Crud.rows(jdbc.sql(sql.toString()).params(p).query().listOfRows());
        for (var r : rows) { Object t = r.get("tags"); if (t instanceof java.sql.Array a) try { r.put("tags", Arrays.asList((String[]) a.getArray())); } catch (Exception e) { r.put("tags", List.of()); } }
        return rows;
    }

    @GetMapping("/{id}")
    Map<String, Object> get(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "viewer");
        var n = Crud.rows(jdbc.sql("select id, folder_id, title, kind, format, body, pinned, locked, note_date, archived_at, created_at, updated_at from notes where id = ? and workspace_id = ?").param(id).param(ws).query().listOfRows())
            .stream().findFirst().orElseThrow(() -> ApiException.notFound("Note"));
        var m = new LinkedHashMap<>(n);
        m.put("tags", jdbc.sql("select t.name from note_tags nt join tags t on t.id = nt.tag_id where nt.note_id = ? order by t.name").param(id).query(String.class).list());
        m.put("backlinks", Crud.rows(jdbc.sql("select n.id, n.title from note_links l join notes n on n.id = l.from_note where l.to_note = ? and n.archived_at is null order by n.title").param(id).query().listOfRows()));
        m.put("links", Crud.rows(jdbc.sql("select n.id, n.title from note_links l join notes n on n.id = l.to_note where l.from_note = ? order by n.title").param(id).query().listOfRows()));
        m.put("refs", Crud.rows(jdbc.sql("""
            select r.kind, r.ref_id, coalesce(t.title, g.title, p.name) title from note_refs r left join tasks t on r.kind = 'task' and t.id = r.ref_id left join goals g on r.kind = 'goal' and g.id = r.ref_id
            left join projects p on r.kind = 'project' and p.id = r.ref_id where r.note_id = ?""").param(id).query().listOfRows()));
        m.put("versions", Crud.rows(jdbc.sql("select id, title, saved_at from note_versions where note_id = ? order by saved_at desc limit 30").param(id).query().listOfRows()));
        return m;
    }

    @PostMapping
    @Transactional
    Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String format = str(b.get("format"), "html"), body = "html".equals(format) ? clean(str(b.get("body"), "")) : str(b.get("body"), "");
        checkFolder(ws, b);
        UUID id = Crud.insert(jdbc, "notes", Map.of("workspace_id", ws, "created_by", u, "body", body, "body_text", text(format, body)), List.of("title:text", "kind:text", "format:text", "folder_id:uuid", "note_date:date"), b, "title");
        afterSave(ws, id, body, format, b);
        return Map.of("id", id);
    }

    /** Get-or-create the daily note for a date (the user's own today when omitted). */
    @PostMapping("/daily")
    @Transactional
    Map<String, Object> daily(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) LocalDate date) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); LocalDate d = date != null ? date : zones.today(u);
        UUID id = jdbc.sql("select id from notes where workspace_id = ? and created_by = ? and kind = 'daily' and note_date = ?").param(ws).param(u).param(d).query(UUID.class).optional().orElseGet(() ->
            jdbc.sql("insert into notes(workspace_id, created_by, title, kind, note_date, body) values (?,?,?,'daily',?,'<p></p>') returning id").param(ws).param(u).param("Daily note " + d).param(d).query(UUID.class).single());
        return Map.of("id", id);
    }

    @PatchMapping("/{id}")
    @Transactional
    void update(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var cur = jdbc.sql("select title, body, format, locked from notes where id = ? and workspace_id = ?").param(id).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Note"));
        boolean contentChange = b.containsKey("body") || b.containsKey("title") || b.containsKey("format") || b.containsKey("folderId");
        if (Boolean.TRUE.equals(cur.get("locked")) && contentChange) throw ApiException.conflict("This note is locked. Unlock it to edit.");
        checkFolder(ws, b);
        String format = str(b.get("format"), (String) cur.get("format"));
        List<String> cols = new ArrayList<>(List.of("title:text", "kind:text", "format:text", "folder_id:uuid", "pinned:boolean", "locked:boolean"));
        Map<String, Object> body = new HashMap<>(b); String extra = "updated_at = now()";
        Map<String, Object> params = new HashMap<>(Map.of("id", id, "ws", ws));
        if (b.containsKey("body")) {
            String nb = "html".equals(format) ? clean(str(b.get("body"), "")) : str(b.get("body"), "");
            snapshot(id, u, cur, nb);
            extra += ", body = :nb, body_text = :nt"; params.put("nb", nb); params.put("nt", text(format, nb));
        }
        Crud.update(jdbc, "notes", "id = :id and workspace_id = :ws", params, cols, body, extra);
        if (b.containsKey("body")) afterSave(ws, id, str(b.get("body"), ""), format, b); else if (b.containsKey("tags")) setTags(ws, id, b.get("tags"));
    }

    /** Keep a version of the previous state at most every 10 minutes while editing. */
    private void snapshot(UUID id, UUID u, Map<String, Object> cur, String newBody) {
        if (Objects.equals(cur.get("body"), newBody)) return;
        boolean recent = jdbc.sql("select exists(select 1 from note_versions where note_id = ? and saved_at > now() - interval '10 minutes')").param(id).query(Boolean.class).single();
        if (!recent) jdbc.sql("insert into note_versions(note_id, title, body, saved_by) values (?,?,?,?)").param(id).param(cur.get("title")).param(cur.get("body")).param(u).update();
    }

    @PostMapping("/{id}/versions/{vid}/restore")
    @Transactional
    void restore(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID vid) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var cur = jdbc.sql("select title, body, format, locked from notes where id = ? and workspace_id = ?").param(id).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Note"));
        if (Boolean.TRUE.equals(cur.get("locked"))) throw ApiException.conflict("This note is locked. Unlock it to edit.");
        var v = jdbc.sql("select title, body from note_versions where id = ? and note_id = ?").param(vid).param(id).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Version"));
        jdbc.sql("insert into note_versions(note_id, title, body, saved_by) values (?,?,?,?)").param(id).param(cur.get("title")).param(cur.get("body")).param(u).update();
        String body = "html".equals(cur.get("format")) ? clean((String) v.get("body")) : (String) v.get("body");
        jdbc.sql("update notes set title = ?, body = ?, body_text = ?, updated_at = now() where id = ?").param(v.get("title")).param(body).param(text((String) cur.get("format"), body)).param(id).update();
        rebuildLinks(ws, id, text((String) cur.get("format"), body));
    }

    @PostMapping("/{id}/archive") void archive(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam(defaultValue = "true") boolean on) {
        workspaces.requireRole(ws, uid(j), "member");
        if (jdbc.sql("update notes set archived_at = case when ? then now() else null end where id = ? and workspace_id = ?").param(on).param(id).param(ws).update() == 0) throw ApiException.notFound("Note"); }
    @DeleteMapping("/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "admin");
        if (jdbc.sql("delete from notes where id = ? and workspace_id = ?").param(id).param(ws).update() == 0) throw ApiException.notFound("Note"); }

    @PostMapping("/{id}/duplicate") Map<String, Object> duplicate(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        UUID n = jdbc.sql("insert into notes(workspace_id, folder_id, title, kind, format, body, body_text, created_by) select workspace_id, folder_id, title || ' (copy)', case when kind = 'daily' then 'note' else kind end, format, body, body_text, ? from notes where id = ? and workspace_id = ? returning id")
            .param(u).param(id).param(ws).query(UUID.class).optional().orElseThrow(() -> ApiException.notFound("Note"));
        jdbc.sql("insert into note_tags(note_id, tag_id) select ?, tag_id from note_tags where note_id = ?").param(n).param(id).update();
        return Map.of("id", n); }

    // ---------- references to tasks / goals / projects ----------
    @PostMapping("/{id}/refs") void addRef(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, String> b) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id);
        String kind = b.get("kind"); String table = switch (String.valueOf(kind)) { case "task" -> "tasks"; case "goal" -> "goals"; case "project" -> "projects"; default -> throw new ApiException(HttpStatus.BAD_REQUEST, "kind must be task, goal or project"); };
        UUID ref = UUID.fromString(b.get("refId"));
        if (jdbc.sql("select count(*) from " + table + " where id = ? and workspace_id = ?").param(ref).param(ws).query(Long.class).single() == 0) throw ApiException.notFound(kind);
        jdbc.sql("insert into note_refs(note_id, kind, ref_id) values (?,?,?) on conflict do nothing").param(id).param(kind).param(ref).update(); }
    @DeleteMapping("/{id}/refs/{kind}/{ref}") void delRef(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable String kind, @PathVariable UUID ref) {
        workspaces.requireRole(ws, uid(j), "member"); own(ws, id); jdbc.sql("delete from note_refs where note_id = ? and kind = ? and ref_id = ?").param(id).param(kind).param(ref).update(); }

    /** Knowledge graph: every active note plus the [[links]] between them. */
    @GetMapping("/graph")
    Map<String, Object> graph(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        workspaces.requireRole(ws, uid(j), "viewer");
        return Map.of("nodes", Crud.rows(jdbc.sql("select id, title, (select count(*) from note_links l where l.from_note = n.id or l.to_note = n.id) degree from notes n where workspace_id = ? and archived_at is null limit 500").param(ws).query().listOfRows()),
            "edges", Crud.rows(jdbc.sql("select l.from_note, l.to_note from note_links l join notes a on a.id = l.from_note where a.workspace_id = ? and a.archived_at is null").param(ws).query().listOfRows()));
    }

    /** Import markdown/plain text as a note. */
    @PostMapping("/import")
    Map<String, Object> importText(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String title = str(b.get("title"), "Imported note"), body = str(b.get("body"), "");
        if (body.length() > 2_000_000) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "File too large");
        UUID id = jdbc.sql("insert into notes(workspace_id, created_by, title, format, body, body_text) values (?,?,?,'markdown',?,?) returning id").param(ws).param(u).param(title).param(body).param(body).query(UUID.class).single();
        rebuildLinks(ws, id, body); return Map.of("id", id); }

    @GetMapping(value = "/{id}/export.md", produces = "text/markdown")
    ResponseEntity<String> export(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "viewer");
        var n = jdbc.sql("select title, format, body, body_text from notes where id = ? and workspace_id = ?").param(id).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Note"));
        String out = "# " + n.get("title") + "\n\n" + ("html".equals(n.get("format")) ? n.get("body_text") : n.get("body"));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=note.md").header("X-Content-Type-Options", "nosniff").body(out); }

    // ---------- helpers ----------
    private void afterSave(UUID ws, UUID id, String rawBody, String format, Map<String, Object> b) {
        String body = jdbc.sql("select body_text from notes where id = ?").param(id).query(String.class).single();
        rebuildLinks(ws, id, body); if (b.containsKey("tags")) setTags(ws, id, b.get("tags"));
    }
    private void rebuildLinks(UUID ws, UUID id, String text) {
        jdbc.sql("delete from note_links where from_note = ?").param(id).update();
        Matcher m = WIKI.matcher(text); Set<String> seen = new HashSet<>();
        while (m.find()) { String t = m.group(1).trim().toLowerCase(); if (!seen.add(t) || seen.size() > 100) continue;
            jdbc.sql("insert into note_links(from_note, to_note) select ?, id from notes where workspace_id = ? and lower(title) = ? and id <> ? and archived_at is null limit 1 on conflict do nothing").param(id).param(ws).param(t).param(id).update(); }
    }
    @SuppressWarnings("unchecked")
    private void setTags(UUID ws, UUID id, Object tags) {
        jdbc.sql("delete from note_tags where note_id = ?").param(id).update();
        if (!(tags instanceof List<?> l)) return;
        for (Object o : new LinkedHashSet<>((List<Object>) l)) { String name = String.valueOf(o).trim(); if (name.isEmpty() || name.length() > 50) continue;
            jdbc.sql("insert into tags(workspace_id, name) values (?,?) on conflict (workspace_id, lower(name)) do nothing").param(ws).param(name).update();
            jdbc.sql("insert into note_tags(note_id, tag_id) select ?, id from tags where workspace_id = ? and lower(name) = lower(?) on conflict do nothing").param(id).param(ws).param(name).update(); }
    }
    private void checkFolder(UUID ws, Map<String, Object> b) {
        Object f = b.get("folderId"); if (f == null || f.toString().isBlank()) return;
        if (jdbc.sql("select count(*) from note_folders where id = cast(? as uuid) and workspace_id = ?").param(f.toString()).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Folder");
    }
    private void own(UUID ws, UUID id) { if (jdbc.sql("select count(*) from notes where id = ? and workspace_id = ?").param(id).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Note"); }
    private static String str(Object o, String d) { return o == null ? d : o.toString(); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
