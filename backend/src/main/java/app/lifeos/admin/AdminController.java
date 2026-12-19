package app.lifeos.admin;

import app.lifeos.common.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Instance administration (the first account created is the administrator). Sees accounts and counts, never anyone's content. */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    private final JdbcClient jdbc;
    public AdminController(JdbcClient jdbc) { this.jdbc = jdbc; }
    private UUID admin(Jwt j) { UUID u = UUID.fromString(j.getSubject()); if (jdbc.sql("select count(*) from users where id = ? and is_admin and disabled_at is null").param(u).query(Long.class).single() == 0) throw ApiException.forbidden("Administrator only"); return u; }

    /** Always 200: lets the UI decide whether to show the administration section without causing an error for ordinary users. */
    @GetMapping("/me")
    Map<String, Object> me(@AuthenticationPrincipal Jwt j) { return Map.of("admin", jdbc.sql("select count(*) from users where id = ? and is_admin and disabled_at is null").param(UUID.fromString(j.getSubject())).query(Long.class).single() > 0); }

    @GetMapping("/overview")
    Map<String, Object> overview(@AuthenticationPrincipal Jwt j) {
        admin(j); Map<String, Object> m = new LinkedHashMap<>();
        m.put("users", jdbc.sql("select count(*) from users").query(Long.class).single()); m.put("disabledUsers", jdbc.sql("select count(*) from users where disabled_at is not null").query(Long.class).single());
        m.put("workspaces", jdbc.sql("select count(*) from workspaces").query(Long.class).single()); m.put("tasks", jdbc.sql("select count(*) from tasks where deleted_at is null").query(Long.class).single());
        m.put("notes", jdbc.sql("select count(*) from notes").query(Long.class).single()); m.put("documents", jdbc.sql("select count(*) from documents").query(Long.class).single());
        m.put("databaseBytes", jdbc.sql("select pg_database_size(current_database())").query(Long.class).single());
        m.put("pendingNotifications", jdbc.sql("select count(*) from notifications where read_at is null").query(Long.class).single());
        m.put("aiRequests24h", jdbc.sql("select count(*) from ai_usage where created_at > now() - interval '1 day'").query(Long.class).single());
        m.put("automationFailures24h", jdbc.sql("select count(*) from automation_runs where not ok and created_at > now() - interval '1 day'").query(Long.class).single());
        return m;
    }
    @GetMapping("/users")
    List<Map<String, Object>> users(@AuthenticationPrincipal Jwt j) { admin(j); return Crud.rows(jdbc.sql("select id, email, display_name, created_at, is_admin, disabled_at from users order by created_at limit 500").query().listOfRows()); }

    @PatchMapping("/users/{id}")
    void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID me = admin(j);
        if (b.containsKey("disabled")) { if (id.equals(me)) throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot disable yourself"); boolean d = Boolean.TRUE.equals(b.get("disabled"));
            if (jdbc.sql("update users set disabled_at = case when ? then coalesce(disabled_at, now()) else null end where id = ?").param(d).param(id).update() == 0) throw ApiException.notFound("User");
            if (d) jdbc.sql("update refresh_tokens set revoked_at = now() where user_id = ? and revoked_at is null").param(id).update(); }
        if (b.containsKey("isAdmin")) { boolean a = Boolean.TRUE.equals(b.get("isAdmin")); if (!a && id.equals(me)) throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot remove your own administrator role"); jdbc.sql("update users set is_admin = ? where id = ?").param(a).param(id).update(); }
    }
}
