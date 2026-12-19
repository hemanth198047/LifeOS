package app.lifeos.journal;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.common.UserZone;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Private journal: every query is scoped to the signed-in user, never to the workspace. Content is never sent to AI providers by this module. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/journal")
public class JournalController {
    static final List<String> COLS = List.of("entry_date:date", "kind:text", "title:text", "body:text", "mood:smallint", "hidden:boolean");
    static final List<String> PROMPTS = List.of("Pick one moment from today and tell it as a story: who was there, what happened, when, where, why it mattered, and how it felt or went.", "What is one thing that went well today, and what made it possible?", "What drained your energy today, and what gave you energy?", "Who or what are you grateful for right now?",
        "What did you learn today that you want to remember?", "If tomorrow could go perfectly, what would the first hour look like?", "What are you avoiding, and what is the smallest next step?", "What would you tell a friend in your situation?");
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final UserZone zones;
    public JournalController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { this.jdbc = jdbc; this.workspaces = workspaces; this.zones = zones; }

    private static final String SEL = "select id, entry_date, kind, title, mood, hidden, case when hidden and not :reveal then '' else body end body, created_at, updated_at from journal_entries ";

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to, @RequestParam(required = false) String q,
                                   @RequestParam(required = false) String kind, @RequestParam(defaultValue = "false") boolean reveal, @RequestParam(defaultValue = "100") int limit) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        StringBuilder sql = new StringBuilder(SEL + "where user_id = :u and workspace_id = :ws");
        Map<String, Object> p = new HashMap<>(Map.of("u", u, "ws", ws, "reveal", reveal));
        if (from != null) { sql.append(" and entry_date >= :from"); p.put("from", from); }
        if (to != null) { sql.append(" and entry_date <= :to"); p.put("to", to); }
        if (kind != null) { sql.append(" and kind = :kind"); p.put("kind", kind); }
        if (q != null && !q.isBlank()) { sql.append(" and not hidden and search @@ websearch_to_tsquery('simple', :q)"); p.put("q", q); }   // locked entries never appear in search
        sql.append(" order by entry_date desc, created_at desc limit ").append(Math.max(1, Math.min(limit, 500)));
        return Crud.rows(jdbc.sql(sql.toString()).params(p).query().listOfRows());
    }

    @GetMapping("/{id}")
    Map<String, Object> get(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam(defaultValue = "false") boolean reveal) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        return Crud.rows(jdbc.sql(SEL + "where id = :id and user_id = :u and workspace_id = :ws").param("id", id).param("u", u).param("ws", ws).param("reveal", reveal).query().listOfRows()).stream().findFirst().orElseThrow(() -> ApiException.notFound("Entry")); }

    @PostMapping Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        Map<String, Object> body = new HashMap<>(b); body.putIfAbsent("entryDate", zones.today(u).toString());
        return Map.of("id", Crud.insert(jdbc, "journal_entries", Map.of("workspace_id", ws, "user_id", u), COLS, body)); }
    @PatchMapping("/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        if (Crud.update(jdbc, "journal_entries", "id = :id and user_id = :u and workspace_id = :ws", Map.of("id", id, "u", u, "ws", ws), COLS, b, "updated_at = now()") == 0) throw ApiException.notFound("Entry"); }
    @DeleteMapping("/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); jdbc.sql("delete from journal_entries where id = ? and user_id = ? and workspace_id = ?").param(id).param(u).param(ws).update(); }

    /** Days of a month that have entries (journal calendar). */
    @GetMapping("/calendar")
    List<Map<String, Object>> calendar(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam String month) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); YearMonth ym = YearMonth.parse(month);
        return Crud.rows(jdbc.sql("select entry_date, count(*) entries, max(mood) mood from journal_entries where user_id = ? and workspace_id = ? and entry_date between ? and ? group by 1 order by 1").param(u).param(ws).param(ym.atDay(1)).param(ym.atEndOfMonth()).query().listOfRows()); }

    /** Entries from the same calendar day in earlier years. */
    @GetMapping("/on-this-day")
    List<Map<String, Object>> onThisDay(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate t = zones.today(u);
        return Crud.rows(jdbc.sql("select id, entry_date, kind, title, left(body, 240) body from journal_entries where user_id = ? and workspace_id = ? and not hidden and entry_date < ? and extract(month from entry_date) = ? and extract(day from entry_date) = ? order by entry_date desc limit 10")
            .param(u).param(ws).param(t.withDayOfYear(1)).param(t.getMonthValue()).param(t.getDayOfMonth()).query().listOfRows()); }

    @GetMapping("/prompts") List<String> prompts() { return PROMPTS; }

    @GetMapping(value = "/export.md", produces = "text/markdown")
    ResponseEntity<String> export(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); StringBuilder sb = new StringBuilder("# Journal export\n\n");
        for (var r : jdbc.sql("select entry_date, kind, title, body, hidden from journal_entries where user_id = ? and workspace_id = ? order by entry_date, created_at").param(u).param(ws).query().listOfRows())
            sb.append("## ").append(r.get("entry_date")).append(" · ").append(r.get("kind")).append(r.get("title") == null ? "" : " · " + r.get("title")).append("\n\n").append(r.get("body")).append("\n\n");
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=journal.md").header("X-Content-Type-Options", "nosniff").body(sb.toString()); }

    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
