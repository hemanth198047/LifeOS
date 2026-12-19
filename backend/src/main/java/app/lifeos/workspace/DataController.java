package app.lifeos.workspace;

import app.lifeos.common.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Your data, portable: full JSON backup of a workspace and CSV import/export of tasks. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}")
public class DataController {
    private static final Set<String> EXCLUDE = Set.of("ai_usage", "ai_cache", "ai_proposals", "notifications", "refresh_tokens", "document_versions");
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final UserZone zone;
    public DataController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zone) { this.jdbc = jdbc; this.workspaces = workspaces; this.zone = zone; }

    /** Every table that has a workspace_id, as JSON rows (your own personal-module rows only). File contents are not included, only their metadata. */
    @GetMapping("/export")
    ResponseEntity<byte[]> export(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = UUID.fromString(j.getSubject()); workspaces.requireRole(ws, u, "admin");
        Map<String, Object> out = new LinkedHashMap<>(); out.put("format", "lifeos-export-v1"); out.put("exportedAt", java.time.Instant.now().toString());
        out.put("workspace", jdbc.sql("select to_jsonb(w)::text from workspaces w where id = ?").param(ws).query(String.class).single());
        Map<String, Object> tables = new LinkedHashMap<>();
        for (String t : jdbc.sql("select c.table_name from information_schema.columns c join information_schema.tables x on x.table_name = c.table_name and x.table_schema = c.table_schema and x.table_type = 'BASE TABLE' where c.table_schema = 'public' and c.column_name = 'workspace_id' order by 1").query(String.class).list()) {
            if (EXCLUDE.contains(t) || t.equals("workspaces")) continue;
            boolean personal = jdbc.sql("select count(*) from information_schema.columns where table_schema = 'public' and table_name = ? and column_name = 'user_id'").param(t).query(Long.class).single() > 0;
            String sql = "select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb)::text from (select * from \"" + t + "\" where workspace_id = ?" + (personal ? " and user_id = ?" : "") + " limit 50000) x";
            var q = jdbc.sql(sql).param(ws); if (personal) q = q.param(u);
            String rows = q.query(String.class).single(); if (!rows.equals("[]")) tables.put(t, new RawJson(rows));
        }
        out.put("tables", tables);
        try { var m = new com.fasterxml.jackson.databind.ObjectMapper(); m.registerModule(new com.fasterxml.jackson.databind.module.SimpleModule().addSerializer(RawJson.class, new com.fasterxml.jackson.databind.JsonSerializer<>() { public void serialize(RawJson r, com.fasterxml.jackson.core.JsonGenerator g, com.fasterxml.jackson.databind.SerializerProvider p) throws java.io.IOException { g.writeRawValue(r.json); } }));
            Object wsJson = out.get("workspace"); out.put("workspace", new RawJson((String) wsJson));
            return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"lifeos-export.json\"").header("X-Content-Type-Options", "nosniff").contentType(MediaType.APPLICATION_JSON).body(m.writeValueAsBytes(out));
        } catch (Exception e) { throw new IllegalStateException("export failed"); }
    }
    record RawJson(String json) {}

    @GetMapping(value = "/tasks/export.csv", produces = "text/csv")
    ResponseEntity<byte[]> tasksCsv(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        workspaces.requireRole(ws, UUID.fromString(j.getSubject()), "viewer"); StringBuilder sb = new StringBuilder("title,description,status,priority,due_date,estimate_minutes\n");
        for (var r : jdbc.sql("select title, description, status, priority, due_date, estimate_minutes from tasks where workspace_id = ? and deleted_at is null order by created_at").param(ws).query().listOfRows())
            sb.append(String.join(",", Csv.cell(r.get("title")), Csv.cell(r.get("description")), Csv.cell(r.get("status")), Csv.cell(r.get("priority")), Csv.cell(r.get("due_date")), Csv.cell(r.get("estimate_minutes")))).append('\n');
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"tasks.csv\"").header("X-Content-Type-Options", "nosniff").body(sb.toString().getBytes(StandardCharsets.UTF_8));
    }

    /** Body: {"csv": "...", "dryRun": true}. Headers: title (required), description, status, priority, due_date, estimate_minutes. Validates every row before inserting any. */
    @PostMapping("/tasks/import")
    Map<String, Object> importCsv(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = UUID.fromString(j.getSubject()); workspaces.requireRole(ws, u, "member"); String csv = String.valueOf(b.get("csv"));
        if (csv.length() > 2_000_000) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "CSV too large");
        var rows = Csv.parse(csv); if (rows.size() < 2) throw new ApiException(HttpStatus.BAD_REQUEST, "The CSV needs a header row and at least one task");
        List<String> head = rows.get(0).stream().map(h -> h.trim().toLowerCase().replace(' ', '_')).toList(); int ti = head.indexOf("title"); if (ti < 0) throw new ApiException(HttpStatus.BAD_REQUEST, "Missing a 'title' column");
        List<Map<String, Object>> ok = new ArrayList<>(); List<String> errors = new ArrayList<>(); Set<String> statuses = Set.of("todo", "in_progress", "waiting", "someday", "done", "cancelled");
        for (int i = 1; i < rows.size() && i <= 5000; i++) { var r = rows.get(i); if (r.stream().allMatch(String::isBlank)) continue; Map<String, Object> t = new LinkedHashMap<>();
            java.util.function.Function<String, String> g = k -> { int x = head.indexOf(k); return x >= 0 && x < r.size() ? r.get(x).trim() : ""; };
            try { String title = g.apply("title"); if (title.isEmpty() || title.length() > 300) throw new IllegalArgumentException("title"); t.put("title", title); t.put("description", g.apply("description").isEmpty() ? null : g.apply("description"));
                String st = g.apply("status").isEmpty() ? "todo" : g.apply("status").toLowerCase(); if (!statuses.contains(st)) throw new IllegalArgumentException("status"); t.put("status", st);
                int pr = g.apply("priority").isEmpty() ? 0 : Integer.parseInt(g.apply("priority")); if (pr < 0 || pr > 4) throw new IllegalArgumentException("priority"); t.put("priority", pr);
                t.put("due", g.apply("due_date").isEmpty() ? null : java.time.LocalDate.parse(g.apply("due_date")).toString());
                t.put("est", g.apply("estimate_minutes").isEmpty() ? null : Math.max(0, Integer.parseInt(g.apply("estimate_minutes")))); ok.add(t);
            } catch (Exception e) { errors.add("Row " + (i + 1) + ": invalid " + (e.getMessage() == null ? "value" : e.getMessage())); } }
        if (Boolean.TRUE.equals(b.get("dryRun")) || !errors.isEmpty()) return Map.of("imported", 0, "valid", ok.size(), "errors", errors, "dryRun", true);
        for (var t : ok) jdbc.sql("insert into tasks(workspace_id, title, description, status, priority, due_date, estimate_minutes, created_by, completed_at) values (?,?,?,?,?,cast(? as date),?,?, case when ? = 'done' then now() end)").param(ws).param(t.get("title")).param(t.get("description")).param(t.get("status")).param(t.get("priority")).param(t.get("due")).param(t.get("est")).param(u).param(t.get("status")).update();
        return Map.of("imported", ok.size(), "valid", ok.size(), "errors", errors, "dryRun", false);
    }
}
