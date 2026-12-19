package app.lifeos.common;

import app.lifeos.workspace.WorkspaceService;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.jwt.Jwt;

/** Base for module controllers that expose plain records via {@link Res} at /{res}. Subclasses add their special endpoints with literal paths (which win over /{res}). */
public abstract class ResourceController {
    protected final JdbcClient jdbc; protected final WorkspaceService workspaces;
    protected ResourceController(JdbcClient jdbc, WorkspaceService workspaces) { this.jdbc = jdbc; this.workspaces = workspaces; }
    protected abstract Map<String, Res> resources();

    protected Res res(String name) { Res r = resources().get(name); if (r == null) throw ApiException.notFound("Resource"); return r; }
    protected static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }

    protected List<Map<String, Object>> doList(Jwt j, UUID ws, String name, Map<String, String> q) { workspaces.requireRole(ws, uid(j), "viewer"); return res(name).list(jdbc, ws, uid(j), q); }
    protected Map<String, Object> doCreate(Jwt j, UUID ws, String name, Map<String, Object> b) { workspaces.requireRole(ws, uid(j), "member"); return Map.of("id", res(name).create(jdbc, ws, uid(j), b)); }
    protected void doPatch(Jwt j, UUID ws, String name, UUID id, Map<String, Object> b) { workspaces.requireRole(ws, uid(j), "member"); res(name).update(jdbc, ws, uid(j), id, b); }
    protected void doDelete(Jwt j, UUID ws, String name, UUID id) { workspaces.requireRole(ws, uid(j), "member"); res(name).delete(jdbc, ws, uid(j), id); }
}
