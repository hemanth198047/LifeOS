package app.lifeos.lifearea;

import app.lifeos.common.ApiException;
import app.lifeos.workspace.WorkspaceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/life-areas")
public class LifeAreaController {
    public record AreaRequest(@NotBlank @Size(max = 100) String name, UUID parentId,
                              @Pattern(regexp = "#[0-9A-Fa-f]{6}") String color, @Size(max = 40) String icon,
                              @Size(max = 1000) String description) {}

    private final JdbcClient jdbc;
    private final WorkspaceService workspaces;
    public LifeAreaController(JdbcClient jdbc, WorkspaceService workspaces) { this.jdbc = jdbc; this.workspaces = workspaces; }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID workspaceId) {
        workspaces.requireRole(workspaceId, uid(jwt), "viewer");
        return jdbc.sql("""
            select id, parent_id, name, color, icon, description, sort_order from life_areas
            where workspace_id = ? and not archived order by sort_order, name""").param(workspaceId).query().listOfRows();
    }

    @PostMapping
    Map<String, Object> create(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID workspaceId, @Valid @RequestBody AreaRequest r) {
        workspaces.requireRole(workspaceId, uid(jwt), "member");
        if (r.parentId() != null) requireInWorkspace(workspaceId, r.parentId());
        UUID id = jdbc.sql("""
            insert into life_areas(workspace_id, parent_id, name, color, icon, description, sort_order)
            values (?,?,?,?,?,?, coalesce((select max(sort_order)+1 from life_areas where workspace_id = ?), 0)) returning id""")
            .param(workspaceId).param(r.parentId()).param(r.name().trim()).param(r.color() == null ? "#0D9488" : r.color())
            .param(r.icon() == null ? "circle" : r.icon()).param(r.description()).param(workspaceId).query(UUID.class).single();
        return Map.of("id", id);
    }

    @PutMapping("/{areaId}")
    Map<String, Object> update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID workspaceId, @PathVariable UUID areaId, @Valid @RequestBody AreaRequest r) {
        workspaces.requireRole(workspaceId, uid(jwt), "member");
        if (r.parentId() != null) {
            if (r.parentId().equals(areaId)) throw ApiException.conflict("An area cannot be its own parent");
            requireInWorkspace(workspaceId, r.parentId());
        }
        int n = jdbc.sql("""
            update life_areas set name = ?, parent_id = ?, color = coalesce(?, color), icon = coalesce(?, icon), description = ?
            where id = ? and workspace_id = ?""")
            .param(r.name().trim()).param(r.parentId()).param(r.color()).param(r.icon()).param(r.description())
            .param(areaId).param(workspaceId).update();
        if (n == 0) throw ApiException.notFound("Life area");
        return Map.of("id", areaId);
    }

    /** Archive instead of hard delete so linked records are never orphaned. */
    @DeleteMapping("/{areaId}")
    Map<String, String> archive(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID workspaceId, @PathVariable UUID areaId) {
        workspaces.requireRole(workspaceId, uid(jwt), "member");
        int n = jdbc.sql("update life_areas set archived = true where id = ? and workspace_id = ?").param(areaId).param(workspaceId).update();
        if (n == 0) throw ApiException.notFound("Life area");
        return Map.of("status", "archived");
    }

    private void requireInWorkspace(UUID workspaceId, UUID areaId) {
        if (jdbc.sql("select count(*) from life_areas where id = ? and workspace_id = ?").param(areaId).param(workspaceId).query(Long.class).single() == 0)
            throw ApiException.notFound("Parent life area");
    }

    private static UUID uid(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
}
