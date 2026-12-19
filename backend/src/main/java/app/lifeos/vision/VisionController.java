package app.lifeos.vision;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.workspace.WorkspaceService;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Vision statement, values, dreams, bucket list, quotes, future letters etc.; any item can be converted into a goal, habit or task. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/vision")
public class VisionController {
    static final List<String> COLS = List.of("kind:text", "title:text", "body:text", "image_url:text", "life_area_id:uuid", "deliver_on:date", "sort_order:int");
    private final JdbcClient jdbc; private final WorkspaceService workspaces;
    public VisionController(JdbcClient jdbc, WorkspaceService workspaces) { this.jdbc = jdbc; this.workspaces = workspaces; }

    @GetMapping List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) String kind) {
        workspaces.requireRole(ws, uid(j), "viewer");
        return Crud.rows(jdbc.sql("select id, kind, title, body, image_url, life_area_id, deliver_on, done_at, converted_to, sort_order, created_at from vision_items where workspace_id = ? and (?::text is null or kind = ?) order by kind, sort_order, created_at")
            .param(ws).param(kind).param(kind).query().listOfRows()); }
    @PostMapping Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); checkUrl(b); return Map.of("id", Crud.insert(jdbc, "vision_items", Map.of("workspace_id", ws), COLS, b, "kind", "title")); }
    @PatchMapping("/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "member"); checkUrl(b);
        if (b.containsKey("done")) jdbc.sql("update vision_items set done_at = case when ? then coalesce(done_at, now()) else null end where id = ? and workspace_id = ?").param(Boolean.parseBoolean(String.valueOf(b.get("done")))).param(id).param(ws).update();
        if (b.keySet().stream().anyMatch(k -> !k.equals("done")) && Crud.update(jdbc, "vision_items", "id = :id and workspace_id = :ws", Map.of("id", id, "ws", ws), COLS, b, null) == 0) throw ApiException.notFound("Item"); }
    @DeleteMapping("/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "member"); jdbc.sql("delete from vision_items where id = ? and workspace_id = ?").param(id).param(ws).update(); }

    /** Turn an aspiration into something measurable: goal | habit | task. */
    @PostMapping("/{id}/convert")
    @Transactional
    Map<String, Object> convert(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam String to) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var it = jdbc.sql("select title, body, life_area_id from vision_items where id = ? and workspace_id = ?").param(id).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Item"));
        UUID area = (UUID) it.get("life_area_id");
        UUID made = switch (to) {
            case "goal" -> jdbc.sql("insert into goals(workspace_id, life_area_id, title, purpose, horizon) values (?,?,?,?,'annual') returning id").param(ws).param(area).param(it.get("title")).param(it.get("body")).query(UUID.class).single();
            case "habit" -> jdbc.sql("insert into habits(workspace_id, user_id, life_area_id, name, description) values (?,?,?,?,?) returning id").param(ws).param(u).param(area).param(it.get("title")).param(it.get("body")).query(UUID.class).single();
            case "task" -> jdbc.sql("insert into tasks(workspace_id, life_area_id, title, description, created_by) values (?,?,?,?,?) returning id").param(ws).param(area).param(it.get("title")).param(it.get("body")).param(u).query(UUID.class).single();
            default -> throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "to must be goal, habit or task");
        };
        jdbc.sql("update vision_items set converted_to = ? where id = ?").param(to + ":" + made).param(id).update();
        return Map.of("kind", to, "id", made);
    }
    /** Only http(s) image links: blocks javascript:/data: URLs that would be rendered in <img>/<a>. */
    private static void checkUrl(Map<String, Object> b) {
        Object u = b.get("imageUrl");
        if (u != null && !u.toString().isBlank() && !u.toString().matches("(?i)^https?://\\S+$")) throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "imageUrl must be an http(s) link");
    }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
