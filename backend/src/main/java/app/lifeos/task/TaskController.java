package app.lifeos.task;

import app.lifeos.workspace.WorkspaceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/workspaces/{ws}")
public class TaskController {
    public record TextBody(@NotBlank @Size(max = 2000) String text) {}
    public record ChecklistUpdate(@Size(max = 2000) String text, Boolean done) {}
    public record DateBody(LocalDate date) {}
    public record TitlesBody(@NotEmpty List<@Size(max = 500) String> titles) {}
    public record MergeBody(@NotEmpty List<UUID> sourceIds) {}
    public record BulkBody(@NotEmpty @Size(max = 500) List<UUID> ids, @NotBlank String action, String value) {}
    public record DependencyBody(UUID blockedByTaskId) {}
    public record TemplateBody(@NotBlank @Size(max = 100) String name, UUID fromTaskId) {}

    private final TaskService tasks;
    private final WorkspaceService workspaces;
    public TaskController(TaskService tasks, WorkspaceService workspaces) { this.tasks = tasks; this.workspaces = workspaces; }

    private UUID read(Jwt jwt, UUID ws) { UUID u = UUID.fromString(jwt.getSubject()); workspaces.requireRole(ws, u, "viewer"); return u; }
    private UUID write(Jwt jwt, UUID ws) { UUID u = UUID.fromString(jwt.getSubject()); workspaces.requireRole(ws, u, "member"); return u; }

    @GetMapping("/tasks")
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @RequestParam(required = false) String view,
                                   @RequestParam(required = false) UUID areaId, @RequestParam(required = false) String tag,
                                   @RequestParam(required = false) String q, @RequestParam(required = false) UUID parentId,
                                   @RequestParam(defaultValue = "false") boolean topLevel, @RequestParam(defaultValue = "false") boolean trash) {
        return tasks.list(ws, read(jwt, ws), view, areaId, tag, q, parentId, topLevel, trash);
    }

    @GetMapping("/tasks/{id}") Map<String, Object> get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { read(jwt, ws); return tasks.detail(ws, id); }

    @GetMapping("/tasks/duplicates")
    List<Map<String, Object>> duplicates(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @RequestParam String title) { read(jwt, ws); return tasks.possibleDuplicates(ws, title, null); }

    @PostMapping("/tasks")
    Map<String, Object> create(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @Valid @RequestBody TaskRequest r) {
        UUID u = write(jwt, ws);
        var dups = tasks.possibleDuplicates(ws, r.title(), null);
        return Map.of("id", tasks.create(ws, u, r), "possibleDuplicates", dups);
    }

    @PutMapping("/tasks/{id}")
    Map<String, Object> update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @Valid @RequestBody TaskRequest r) {
        tasks.update(ws, write(jwt, ws), id, r); return Map.of("id", id);
    }

    @PostMapping("/tasks/{id}/complete") Map<String, Object> complete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { return tasks.complete(ws, write(jwt, ws), id); }
    @PostMapping("/tasks/{id}/reopen") Map<String, String> reopen(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { tasks.reopen(ws, write(jwt, ws), id); return Map.of("status", "todo"); }
    @PostMapping("/tasks/{id}/skip") Map<String, Object> skip(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { return tasks.skip(ws, write(jwt, ws), id); }
    @PostMapping("/tasks/{id}/postpone")
    Map<String, String> postpone(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody DateBody b) {
        UUID u = write(jwt, ws);
        tasks.postpone(ws, u, id, b.date() != null ? b.date() : tasks.today(u).plusDays(1)); return Map.of("status", "ok");
    }
    @DeleteMapping("/tasks/{id}") Map<String, String> trash(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { tasks.trash(ws, write(jwt, ws), id); return Map.of("status", "trashed"); }
    @PostMapping("/tasks/{id}/restore") Map<String, String> restore(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { tasks.restore(ws, write(jwt, ws), id); return Map.of("status", "restored"); }
    @DeleteMapping("/tasks/{id}/purge") Map<String, String> purge(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { write(jwt, ws); tasks.purge(ws, id); return Map.of("status", "deleted"); }
    @PostMapping("/tasks/{id}/duplicate") Map<String, Object> duplicate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { return Map.of("id", tasks.duplicate(ws, write(jwt, ws), id)); }
    @PostMapping("/tasks/{id}/split") Map<String, Object> split(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @Valid @RequestBody TitlesBody b) { return Map.of("ids", tasks.split(ws, write(jwt, ws), id, b.titles())); }
    @PostMapping("/tasks/{id}/merge") Map<String, String> merge(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @Valid @RequestBody MergeBody b) { tasks.merge(ws, write(jwt, ws), id, b.sourceIds()); return Map.of("status", "merged"); }
    @PostMapping("/tasks/bulk") Map<String, Object> bulk(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @Valid @RequestBody BulkBody b) { return Map.of("updated", tasks.bulk(ws, write(jwt, ws), b.ids(), b.action(), b.value())); }

    @PostMapping("/tasks/{id}/checklist") Map<String, Object> addItem(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @Valid @RequestBody TextBody b) { write(jwt, ws); return Map.of("id", tasks.addChecklist(ws, id, b.text())); }
    @PutMapping("/tasks/{id}/checklist/{itemId}") Map<String, String> updItem(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID itemId, @RequestBody ChecklistUpdate b) { write(jwt, ws); tasks.updateChecklist(ws, id, itemId, b.text(), b.done()); return Map.of("status", "ok"); }
    @DeleteMapping("/tasks/{id}/checklist/{itemId}") Map<String, String> delItem(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID itemId) { write(jwt, ws); tasks.deleteChecklist(ws, id, itemId); return Map.of("status", "ok"); }
    @PostMapping("/tasks/{id}/comments") Map<String, Object> comment(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @Valid @RequestBody TextBody b) { return Map.of("id", tasks.addComment(ws, write(jwt, ws), id, b.text())); }
    @PostMapping("/tasks/{id}/dependencies") Map<String, String> addDep(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody DependencyBody b) { write(jwt, ws); tasks.addDependency(ws, id, b.blockedByTaskId()); return Map.of("status", "ok"); }
    @DeleteMapping("/tasks/{id}/dependencies/{blockedBy}") Map<String, String> delDep(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id, @PathVariable UUID blockedBy) { write(jwt, ws); tasks.removeDependency(ws, id, blockedBy); return Map.of("status", "ok"); }

    @GetMapping("/tags") List<Map<String, Object>> tags(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws) { read(jwt, ws); return tasks.tags(ws); }
    @DeleteMapping("/tags/{tagId}") Map<String, String> delTag(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID tagId) { write(jwt, ws); tasks.deleteTag(ws, tagId); return Map.of("status", "ok"); }

    @GetMapping("/task-templates") List<Map<String, Object>> templates(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws) { read(jwt, ws); return tasks.templates(ws); }
    @PostMapping("/task-templates") Map<String, Object> saveTemplate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @Valid @RequestBody TemplateBody b) { write(jwt, ws); return Map.of("id", tasks.saveTemplate(ws, b.name(), b.fromTaskId())); }
    @PostMapping("/task-templates/{id}/instantiate") Map<String, Object> instantiate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID ws, @PathVariable UUID id) { return Map.of("id", tasks.instantiate(ws, write(jwt, ws), id)); }
}
