package app.lifeos.search;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.workspace.WorkspaceService;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Universal keyword search (Postgres FTS with prefix + trigram fallback). Semantic search arrives with the AI batch. Journal results are only your own and never include locked entries. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}")
public class SearchController {
    private final JdbcClient jdbc; private final WorkspaceService workspaces;
    public SearchController(JdbcClient jdbc, WorkspaceService workspaces) { this.jdbc = jdbc; this.workspaces = workspaces; }

    @GetMapping("/search")
    List<Map<String, Object>> search(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam String q, @RequestParam(required = false) String types, @RequestParam(defaultValue = "30") int limit) {
        UUID u = UUID.fromString(j.getSubject()); workspaces.requireRole(ws, u, "viewer");
        String term = q == null ? "" : q.trim(); if (term.length() < 2) return List.of(); if (term.length() > 200) throw new ApiException(HttpStatus.BAD_REQUEST, "Query too long");
        Set<String> want = types == null || types.isBlank() ? null : new HashSet<>(Arrays.asList(types.split(",")));
        String like = "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        String tsq = Arrays.stream(term.split("\\s+")).filter(w -> !w.isBlank()).map(w -> w.replaceAll("[^\\p{L}\\p{N}]", "")).filter(w -> !w.isEmpty()).map(w -> w + ":*").reduce((a, b) -> a + " & " + b).orElse("");
        List<Map<String, Object>> all = new ArrayList<>();
        int cap = Math.max(1, Math.min(limit, 100));
        run(all, want, "note", "select id, title, left(body_text, 160) snippet from notes where workspace_id = :ws and archived_at is null and (search @@ to_tsquery('simple', :tsq) or title ilike :like escape '\\' or similarity(title, :q) > 0.3) order by ts_rank(search, to_tsquery('simple', :tsq)) desc limit " + cap, ws, u, term, tsq, like);
        run(all, want, "task", "select id, title, left(coalesce(description,''), 160) snippet from tasks where workspace_id = :ws and deleted_at is null and (title ilike :like escape '\\' or description ilike :like escape '\\' or similarity(title, :q) > 0.3) order by updated_at desc limit " + cap, ws, u, term, tsq, like);
        run(all, want, "project", "select id, name title, left(coalesce(objectives,''), 160) snippet from projects where workspace_id = :ws and archived_at is null and (name ilike :like escape '\\' or objectives ilike :like escape '\\') limit " + cap, ws, u, term, tsq, like);
        run(all, want, "goal", "select id, title, left(coalesce(purpose,''), 160) snippet from goals where workspace_id = :ws and (title ilike :like escape '\\' or purpose ilike :like escape '\\') limit " + cap, ws, u, term, tsq, like);
        run(all, want, "habit", "select id, name title, left(coalesce(description,''), 160) snippet from habits where workspace_id = :ws and user_id = :u and archived_at is null and name ilike :like escape '\\' limit " + cap, ws, u, term, tsq, like);
        run(all, want, "event", "select id, title, left(coalesce(description,''), 160) snippet from events where workspace_id = :ws and deleted_at is null and (title ilike :like escape '\\' or description ilike :like escape '\\') limit " + cap, ws, u, term, tsq, like);
        run(all, want, "journal", "select id, coalesce(title, kind) title, left(body, 160) snippet from journal_entries where workspace_id = :ws and user_id = :u and not hidden and (search @@ to_tsquery('simple', :tsq)) order by entry_date desc limit " + cap, ws, u, term, tsq, like);
        run(all, want, "review", "select id, kind title, '' snippet from reviews where workspace_id = :ws and user_id = :u and search @@ to_tsquery('simple', :tsq) limit " + cap, ws, u, term, tsq, like);
        run(all, want, "vision", "select id, title, left(coalesce(body,''), 160) snippet from vision_items where workspace_id = :ws and title ilike :like escape '\\' limit " + cap, ws, u, term, tsq, like);
        run(all, want, "fin_goal", "select id, name title, left(coalesce(notes,''), 160) snippet from fin_goals where workspace_id = :ws and user_id = :u and name ilike :like escape '\\' limit " + cap, ws, u, term, tsq, like);
        run(all, want, "place", "select id, name title, left(coalesce(address,''), 160) snippet from places where workspace_id = :ws and (name ilike :like escape '\\' or address ilike :like escape '\\') limit " + cap, ws, u, term, tsq, like);
        run(all, want, "trip", "select id, name title, left(coalesce(destination,''), 160) snippet from trips where workspace_id = :ws and (name ilike :like escape '\\' or destination ilike :like escape '\\') limit " + cap, ws, u, term, tsq, like);
        run(all, want, "family_member", "select id, name title, coalesce(relation,'') snippet from family_members where workspace_id = :ws and name ilike :like escape '\\' limit " + cap, ws, u, term, tsq, like);
        run(all, want, "contact", "select id, name title, coalesce(organization,'') snippet from contacts where workspace_id = :ws and user_id = :u and archived_at is null and (name ilike :like escape '\\' or organization ilike :like escape '\\') limit " + cap, ws, u, term, tsq, like);
        run(all, want, "routine", "select id, name title, '' snippet from routines where workspace_id = :ws and user_id = :u and archived_at is null and name ilike :like escape '\\' limit " + cap, ws, u, term, tsq, like);
        run(all, want, "document", "select id, title, category snippet from documents where workspace_id = :ws and user_id = :u and archived_at is null and search @@ to_tsquery('simple', :tsq) limit " + cap, ws, u, term, tsq, like);
        run(all, want, "learning_item", "select id, title, coalesce(author,'') snippet from learning_items where workspace_id = :ws and user_id = :u and title ilike :like escape '\\' limit " + cap, ws, u, term, tsq, like);
        run(all, want, "career_record", "select id, title, coalesce(organization,'') snippet from career_records where workspace_id = :ws and user_id = :u and title ilike :like escape '\\' limit " + cap, ws, u, term, tsq, like);
        run(all, want, "maintenance", "select id, name title, kind snippet from maintenance_items where workspace_id = :ws and archived_at is null and name ilike :like escape '\\' limit " + cap, ws, u, term, tsq, like);
        return all.size() > cap * 4 ? all.subList(0, cap * 4) : all;
    }

    private void run(List<Map<String, Object>> out, Set<String> want, String type, String sql, UUID ws, UUID u, String q, String tsq, String like) {
        if (want != null && !want.contains(type)) return;
        if (tsq.isEmpty() && sql.contains(":tsq")) return;
        var st = jdbc.sql(sql).param("ws", ws).param("q", q).param("like", like);
        if (sql.contains(":u")) st = st.param("u", u);
        if (sql.contains(":tsq")) st = st.param("tsq", tsq);
        for (var r : Crud.rows(st.query().listOfRows())) { var m = new LinkedHashMap<>(r); m.put("type", type); out.add(m); }
    }

    @GetMapping("/saved-searches") List<Map<String, Object>> saved(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = UUID.fromString(j.getSubject()); workspaces.requireRole(ws, u, "viewer");
        return Crud.rows(jdbc.sql("select id, name, query from saved_searches where workspace_id = ? and user_id = ? order by name").param(ws).param(u).query().listOfRows()); }
    @PostMapping("/saved-searches") Map<String, Object> save(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = UUID.fromString(j.getSubject()); workspaces.requireRole(ws, u, "member");
        return Map.of("id", Crud.insert(jdbc, "saved_searches", Map.of("workspace_id", ws, "user_id", u), List.of("name:text", "query:text"), b, "name", "query")); }
    @DeleteMapping("/saved-searches/{id}") void del(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = UUID.fromString(j.getSubject()); workspaces.requireRole(ws, u, "member"); jdbc.sql("delete from saved_searches where id = ? and workspace_id = ? and user_id = ?").param(id).param(ws).param(u).update(); }
}
