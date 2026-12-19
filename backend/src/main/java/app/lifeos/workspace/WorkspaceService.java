package app.lifeos.workspace;

import app.lifeos.common.ApiException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Workspace = hard isolation boundary. Every module query must be scoped through {@link #requireRole}. */
@Service
public class WorkspaceService {
    public static final List<String> ROLE_ORDER = List.of("viewer", "member", "admin", "owner");
    /** Default life areas from master prompt section 9. */
    static final List<String[]> DEFAULT_AREAS = List.of(
        new String[]{"Personal life", "#4F46E5", "user"}, new String[]{"Primary employment", "#0D9488", "briefcase"},
        new String[]{"Secondary employment", "#0D9488", "briefcase"}, new String[]{"Business", "#F59E0B", "building-store"},
        new String[]{"Family", "#F97373", "users"}, new String[]{"Children", "#F97373", "baby-carriage"},
        new String[]{"Education", "#38BDF8", "school"}, new String[]{"Financial life", "#0D9488", "wallet"},
        new String[]{"Health", "#F97373", "heart"}, new String[]{"Fitness", "#F59E0B", "barbell"},
        new String[]{"Spirituality", "#A78BFA", "lotus"}, new String[]{"Relationships", "#F97373", "heart-handshake"},
        new String[]{"Home management", "#38BDF8", "home"}, new String[]{"Travel", "#38BDF8", "plane"},
        new String[]{"Hobbies", "#A78BFA", "palette"}, new String[]{"Social responsibilities", "#0D9488", "heart-handshake"},
        new String[]{"Personal development", "#4F46E5", "seedling"}, new String[]{"Long-term ambitions", "#A78BFA", "target"});

    private final JdbcClient jdbc;
    public WorkspaceService(JdbcClient jdbc) { this.jdbc = jdbc; }

    @Transactional
    public UUID createWorkspace(UUID ownerId, String name, String kind, String color, String icon, boolean seedAreas) {
        UUID id = jdbc.sql("insert into workspaces(name, kind, color, icon, owner_id) values (?,?,?,?,?) returning id")
            .param(name.trim()).param(kind).param(color == null ? "#4F46E5" : color).param(icon == null ? "home" : icon)
            .param(ownerId).query(UUID.class).single();
        jdbc.sql("insert into workspace_members(workspace_id, user_id, role) values (?,?, 'owner')").param(id).param(ownerId).update();
        if (seedAreas) {
            int i = 0;
            for (String[] a : DEFAULT_AREAS) {
                jdbc.sql("insert into life_areas(workspace_id, name, color, icon, sort_order) values (?,?,?,?,?)")
                    .param(id).param(a[0]).param(a[1]).param(a[2]).param(i++).update();
            }
        }
        return id;
    }

    public UUID createPersonalWorkspace(UUID userId) { return createWorkspace(userId, "Personal", "personal", "#4F46E5", "home", true); }

    public List<Map<String, Object>> listForUser(UUID userId) {
        return jdbc.sql("""
            select w.id, w.name, w.kind, w.color, w.icon, m.role from workspaces w
            join workspace_members m on m.workspace_id = w.id
            where m.user_id = ? order by w.created_at""").param(userId).query().listOfRows();
    }

    /** Returns the caller's role or throws 404 (never reveals that a foreign workspace exists). */
    public String requireRole(UUID workspaceId, UUID userId, String minRole) {
        String role = jdbc.sql("select role from workspace_members where workspace_id = ? and user_id = ?")
            .param(workspaceId).param(userId).query(String.class).optional()
            .orElseThrow(() -> ApiException.notFound("Workspace"));
        if (ROLE_ORDER.indexOf(role) < ROLE_ORDER.indexOf(minRole)) throw ApiException.forbidden("Insufficient permissions");
        return role;
    }
}
