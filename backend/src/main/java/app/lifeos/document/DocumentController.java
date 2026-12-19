package app.lifeos.document;

import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * Personal document organiser (not a password manager). Private to the owner. Files are encrypted at rest, versioned, stored under random names and
 * only ever served as downloads (Content-Disposition: attachment, nosniff) so uploaded HTML/SVG can never run in the app's origin.
 * Notifications and logs carry only the title you chose, never file content or document numbers.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/documents")
public class DocumentController extends ResourceController {
    static final long MAX_BYTES = 25L * 1024 * 1024;
    static final Set<String> CATEGORIES = Set.of("identity", "passport", "driving", "insurance", "education", "employment", "medical", "property", "vehicle", "warranty", "receipt", "agreement", "tax", "emergency", "travel", "financial", "other");
    private final FileStore store; private final UserZone zones;
    private final Map<String, Res> R = Map.of("docs", Res.of("documents", "title:text", "category:text", "expires_on:date", "remind_days_before:int", "tags:text[]", "notes:text").personal().archivable().required("title").filters("category").search("title", "notes").order("coalesce(expires_on, '9999-12-31'), title").build());
    public DocumentController(JdbcClient jdbc, WorkspaceService workspaces, FileStore store, UserZone zones) { super(jdbc, workspaces); this.store = store; this.zones = zones; }
    @Override protected Map<String, Res> resources() { return R; }

    @GetMapping List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam Map<String, String> q) {
        var rows = doList(j, ws, "docs", q);
        for (var r : rows) r.put("files", Crud.rows(jdbc.sql("select id, version, original_name, content_type, size_bytes, uploaded_at from document_files where document_id = ? order by version desc").param(r.get("id")).query().listOfRows()));
        return rows; }
    @PostMapping Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) { checkCategory(b); return doCreate(j, ws, "docs", b); }
    @PatchMapping("/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) { checkCategory(b); doPatch(j, ws, "docs", id, b); }
    private void checkCategory(Map<String, Object> b) { Object c = b.get("category"); if (c != null && !CATEGORIES.contains(c.toString())) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown category"); }

    @DeleteMapping("/{id}")
    @Transactional
    void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        List<UUID> files = jdbc.sql("select f.stored_name from document_files f join documents d on d.id = f.document_id where d.id = ? and d.workspace_id = ? and d.user_id = ?").param(id).param(ws).param(u).query(UUID.class).list();
        R.get("docs").delete(jdbc, ws, u, id); files.forEach(store::delete);
    }

    @GetMapping("/categories") List<String> categories() { return CATEGORIES.stream().sorted().toList(); }

    /** Upload a new version of a document's file (max 25 MB). */
    @PostMapping(value = "/{id}/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    Map<String, Object> upload(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam("file") MultipartFile file) throws Exception {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        jdbc.sql("select id from documents where id = ? and workspace_id = ? and user_id = ? for update").param(id).param(ws).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Document"));
        if (file.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Empty file"); if (file.getSize() > MAX_BYTES) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "File is larger than 25 MB");
        String name = cleanName(file.getOriginalFilename()); String type = file.getContentType() == null ? "application/octet-stream" : file.getContentType().replaceAll("[^A-Za-z0-9./+-]", "");
        int v = jdbc.sql("select coalesce(max(version),0) + 1 from document_files where document_id = ?").param(id).query(Integer.class).single();
        UUID stored = UUID.randomUUID(); String sha = store.save(stored, file.getBytes());
        try { UUID fid = jdbc.sql("insert into document_files(document_id, version, original_name, content_type, size_bytes, stored_name, sha256) values (?,?,?,?,?,?,?) returning id").param(id).param(v).param(name).param(type).param(file.getSize()).param(stored).param(sha).query(UUID.class).single(); return Map.of("id", fid, "version", v); }
        catch (RuntimeException e) { store.delete(stored); throw e; }
    }

    @GetMapping("/files/{fileId}")
    ResponseEntity<byte[]> download(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID fileId) throws Exception {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        var f = jdbc.sql("select f.stored_name, f.original_name, f.content_type from document_files f join documents d on d.id = f.document_id where f.id = ? and d.workspace_id = ? and d.user_id = ?").param(fileId).param(ws).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("File"));
        byte[] data = store.load((UUID) f.get("stored_name"));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename((String) f.get("original_name"), java.nio.charset.StandardCharsets.UTF_8).build().toString())
            .header("X-Content-Type-Options", "nosniff").header(HttpHeaders.CACHE_CONTROL, "private, no-store").contentType(MediaType.APPLICATION_OCTET_STREAM).contentLength(data.length).body(data);
    }

    @DeleteMapping("/files/{fileId}")
    @Transactional
    void deleteFile(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID fileId) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var f = jdbc.sql("select f.stored_name from document_files f join documents d on d.id = f.document_id where f.id = ? and d.workspace_id = ? and d.user_id = ?").param(fileId).param(ws).param(u).query(UUID.class).optional().orElseThrow(() -> ApiException.notFound("File"));
        jdbc.sql("delete from document_files where id = ?").param(fileId).update(); store.delete(f);
    }

    /** Expired and expiring-soon documents. */
    @GetMapping("/expiring")
    List<Map<String, Object>> expiring(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "90") int days) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate t = zones.today(u);
        return Crud.rows(jdbc.sql("select id, title, category, expires_on from documents where user_id = ? and workspace_id = ? and archived_at is null and expires_on is not null and expires_on <= ? order by expires_on").param(u).param(ws).param(t.plusDays(Math.max(1, Math.min(days, 730)))).query().listOfRows());
    }

    static String cleanName(String n) { String s = n == null ? "file" : n.replace('\\', '/'); s = s.substring(s.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}]", "").trim(); if (s.isEmpty()) s = "file"; return s.length() > 150 ? s.substring(s.length() - 150) : s; }
}
