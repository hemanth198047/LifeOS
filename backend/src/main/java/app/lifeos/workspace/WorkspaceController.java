package app.lifeos.workspace;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/workspaces")
public class WorkspaceController {
    public record CreateWorkspace(@NotBlank @Size(max = 100) String name,
                                  @Pattern(regexp = "personal|work|business|family|shared") String kind,
                                  @Pattern(regexp = "#[0-9A-Fa-f]{6}") String color, @Size(max = 40) String icon) {}

    private final WorkspaceService workspaces;
    public WorkspaceController(WorkspaceService workspaces) { this.workspaces = workspaces; }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt jwt) { return workspaces.listForUser(UUID.fromString(jwt.getSubject())); }

    @PostMapping
    Map<String, Object> create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateWorkspace r) {
        UUID id = workspaces.createWorkspace(UUID.fromString(jwt.getSubject()), r.name(), r.kind() == null ? "work" : r.kind(), r.color(), r.icon(), true);
        return Map.of("id", id);
    }
}
