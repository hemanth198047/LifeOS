package app.lifeos.inbox;

import app.lifeos.common.ApiException;
import app.lifeos.task.TaskRequest;
import app.lifeos.task.TaskService;
import app.lifeos.workspace.WorkspaceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Universal inbox: capture anything fast, process later. Converting to a task validates and creates it atomically. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/inbox")
public class InboxController {
    public record CaptureRequest(@NotBlank @Size(max = 5000) String rawText,
                                 @Pattern(regexp = "task|note|idea|reminder|link|question|shopping|expense|appointment|thought|plan") String kind,
                                 @Size(max = 20000) String parsed, @Size(max = 40) String source) {}
    public record BatchRequest(@NotEmpty @Size(max = 200) List<@NotBlank @Size(max = 5000) String> lines) {}

    private final JdbcClient jdbc;
    private final WorkspaceService workspaces;
    private final TaskService tasks;
    public InboxController(JdbcClient jdbc, WorkspaceService workspaces, TaskService tasks) { this.jdbc = jdbc; this.workspaces = workspaces; this.tasks = tasks; }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @RequestParam(defaultValue = "pending") String status) {
        workspaces.requireRole(ws, uid(jwt), "viewer");
        return jdbc.sql("""
            select id, kind, raw_text "rawText", parsed, status, source, created_at "createdAt" from inbox_items
            where workspace_id = ? and status = ? order by created_at desc limit 500""").param(ws).param(status).query().listOfRows();
    }

    @PostMapping
    Map<String, Object> capture(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @Valid @RequestBody CaptureRequest r) {
        UUID u = uid(jwt); workspaces.requireRole(ws, u, "member");
        UUID id = insert(ws, u, r.rawText(), r.kind(), r.parsed(), r.source());
        return Map.of("id", id, "possibleDuplicates", tasks.possibleDuplicates(ws, r.rawText(), null));
    }

    @PostMapping("/batch")
    @Transactional
    Map<String, Object> batch(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @Valid @RequestBody BatchRequest r) {
        UUID u = uid(jwt); workspaces.requireRole(ws, u, "member");
        int n = 0;
        for (String line : r.lines()) { if (!line.isBlank()) { insert(ws, u, line.trim(), "task", null, "batch"); n++; } }
        return Map.of("created", n);
    }

    /** Create a task from an inbox item (task payload is validated like any task) and mark the item processed. */
    @PostMapping("/{id}/convert")
    @Transactional
    Map<String, Object> convert(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @Valid @RequestBody TaskRequest r) {
        UUID u = uid(jwt); workspaces.requireRole(ws, u, "member");
        requireItem(ws, id);
        UUID taskId = tasks.create(ws, u, r);
        jdbc.sql("update inbox_items set status='processed', processed_at=now() where id = ?").param(id).update();
        return Map.of("taskId", taskId);
    }

    @PostMapping("/{id}/dismiss")
    Map<String, String> dismiss(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(jwt), "member"); requireItem(ws, id);
        jdbc.sql("update inbox_items set status='dismissed', processed_at=now() where id = ?").param(id).update();
        return Map.of("status", "dismissed");
    }

    private UUID insert(UUID ws, UUID u, String raw, String kind, String parsed, String source) {
        return jdbc.sql("insert into inbox_items(workspace_id, kind, raw_text, parsed, source, created_by) values (?,?,?,?,?,?) returning id")
            .param(ws).param(kind == null ? "task" : kind).param(raw.trim()).param(parsed).param(source == null ? "manual" : source).param(u).query(UUID.class).single();
    }
    private void requireItem(UUID ws, UUID id) {
        if (jdbc.sql("select count(*) from inbox_items where id = ? and workspace_id = ?").param(id).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Inbox item");
    }
    private static UUID uid(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
}
