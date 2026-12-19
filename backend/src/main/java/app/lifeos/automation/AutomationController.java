package app.lifeos.automation;

import app.lifeos.ai.UrlGuard;
import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/workspaces/{ws}/automations")
public class AutomationController {
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final AutomationService service; private final ObjectMapper mapper = new ObjectMapper();
    public AutomationController(JdbcClient jdbc, WorkspaceService workspaces, AutomationService service) { this.jdbc = jdbc; this.workspaces = workspaces; this.service = service; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }

    @GetMapping
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        workspaces.requireRole(ws, uid(j), "viewer");
        return Crud.rows(jdbc.sql("select r.id, r.name, r.trigger, r.conditions::text conditions, r.action, r.params::text params, r.enabled, r.created_at, (select count(*) from automation_runs x where x.rule_id = r.id) runs, (select count(*) from automation_runs x where x.rule_id = r.id and not x.ok) failures from automation_rules r where r.workspace_id = ? order by r.created_at").param(ws).query().listOfRows());
    }
    @PostMapping
    Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "admin");
        if (jdbc.sql("select count(*) from automation_rules where workspace_id = ?").param(ws).query(Long.class).single() >= 50) throw new ApiException(HttpStatus.BAD_REQUEST, "At most 50 rules");
        String name = str(b, "name"), trigger = str(b, "trigger"), action = str(b, "action"); Map<?, ?> params = b.get("params") instanceof Map<?, ?> m ? m : Map.of(), cond = b.get("conditions") instanceof Map<?, ?> c ? c : Map.of();
        if (!List.of("task_created", "task_completed", "task_overdue").contains(trigger)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown trigger");
        if (!List.of("create_task", "notify", "webhook").contains(action)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown action");
        if (action.equals("webhook")) UrlGuard.check(String.valueOf(params.get("url")), false, false);
        if (action.equals("create_task") && String.valueOf(params.get("title")).isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "Give the new task a title");
        if (action.equals("create_task") && trigger.equals("task_overdue")) { /* allowed: one follow-up per overdue task */ }
        try {
            UUID id = jdbc.sql("insert into automation_rules(workspace_id, name, trigger, conditions, action, params, created_by) values (?,?,?,cast(? as jsonb),?,cast(? as jsonb),?) returning id").param(ws).param(name).param(trigger).param(mapper.writeValueAsString(cond)).param(action).param(mapper.writeValueAsString(params)).param(u).query(UUID.class).single();
            return Map.of("id", id);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid rule"); }
    }
    @PatchMapping("/{id}")
    void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        workspaces.requireRole(ws, uid(j), "admin");
        if (jdbc.sql("update automation_rules set enabled = coalesce(cast(? as boolean), enabled), name = coalesce(?, name) where id = ? and workspace_id = ?").param(b.get("enabled") == null ? null : b.get("enabled").toString()).param(b.get("name") == null ? null : b.get("name").toString()).param(id).param(ws).update() == 0) throw ApiException.notFound("Rule");
    }
    @DeleteMapping("/{id}")
    void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) { workspaces.requireRole(ws, uid(j), "admin"); if (jdbc.sql("delete from automation_rules where id = ? and workspace_id = ?").param(id).param(ws).update() == 0) throw ApiException.notFound("Rule"); }
    @GetMapping("/{id}/runs")
    List<Map<String, Object>> runs(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "viewer");
        return Crud.rows(jdbc.sql("select x.id, x.subject_id, x.ok, x.message, x.created_at from automation_runs x join automation_rules r on r.id = x.rule_id where r.id = ? and r.workspace_id = ? order by x.created_at desc limit 50").param(id).param(ws).query().listOfRows());
    }
    /** Evaluate now instead of waiting for the next minute. */
    @PostMapping("/run-now")
    Map<String, Object> runNow(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) { workspaces.requireRole(ws, uid(j), "admin"); return Map.of("fired", service.evaluateAll()); }
    private static String str(Map<String, Object> b, String k) { Object v = b.get(k); if (v == null || v.toString().isBlank() || v.toString().length() > 200) throw new ApiException(HttpStatus.BAD_REQUEST, "Missing " + k); return v.toString().trim(); }
}
