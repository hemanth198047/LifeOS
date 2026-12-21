package app.lifeos.automation;

import app.lifeos.ai.UrlGuard;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Simple "when this happens, do that" rules. Polling based and idempotent: each rule fires once per task (automation_runs).
 * Tasks created by automation are marked so they never trigger further rules (no loops). Failures are recorded, never retried in a storm.
 */
@Service
public class AutomationService {
    private static final Logger log = LoggerFactory.getLogger(AutomationService.class);
    private final JdbcClient jdbc; private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
    public AutomationService(JdbcClient jdbc) { this.jdbc = jdbc; }

    @Scheduled(fixedDelayString = "${lifeos.automation.poll-ms:60000}", initialDelay = 20000)
    public void tick() { try { evaluateAll(); } catch (Exception e) { log.warn("automation tick failed: {}", e.getMessage()); } }

    public int evaluateAll() {
        int fired = 0;
        for (var rule : jdbc.sql("select r.*, now() as tick_at, w.owner_id from automation_rules r join workspaces w on w.id = r.workspace_id where r.enabled").query().listOfRows()) {
            UUID id = (UUID) rule.get("id"), ws = (UUID) rule.get("workspace_id"); String trigger = (String) rule.get("trigger");
            String base = "select t.id, t.title, t.priority from tasks t where t.workspace_id = ? and t.deleted_at is null and coalesce(t.custom_fields->>'automation','') <> 'true' ";
            String sel = switch (trigger) {
                case "task_created" -> base + "and t.created_at > ? and t.created_at <= ?";
                case "task_completed" -> base + "and t.completed_at > ? and t.completed_at <= ?";
                default -> base + "and t.status in ('todo','in_progress','waiting') and t.due_date is not null and t.due_date < current_date and ?::timestamptz is not null and ?::timestamptz is not null";
            };
            var last = rule.get("last_checked_at"); var tick = rule.get("tick_at");
            var subjects = jdbc.sql(sel + " order by t.created_at limit 50").param(ws).param(last).param(tick).query().listOfRows();
            JsonNode cond = parse(rule.get("conditions")), params = parse(rule.get("params"));
            for (var t : subjects) {
                if (cond.hasNonNull("priorityMin") && ((Number) t.get("priority")).intValue() < cond.get("priorityMin").asInt()) continue;
                UUID tid = (UUID) t.get("id");
                if (jdbc.sql("insert into automation_runs(rule_id, subject_id, ok) values (?,?,true) on conflict do nothing").param(id).param(tid).update() == 0) continue;
                String msg; boolean ok = true;
                try { msg = act((String) rule.get("action"), params, ws, (UUID) rule.get("owner_id"), (String) t.get("title"), tid); } catch (Exception e) { ok = false; msg = e.getMessage() == null ? "failed" : e.getMessage(); }
                jdbc.sql("update automation_runs set ok = ?, message = ? where rule_id = ? and subject_id = ?").param(ok).param(clip(msg)).param(id).param(tid).update(); fired++;
            }
            jdbc.sql("update automation_rules set last_checked_at = ? where id = ?").param(tick).param(id).update();
        }
        return fired;
    }

    private String act(String action, JsonNode p, UUID ws, UUID owner, String taskTitle, UUID taskId) throws Exception {
        String text = p.path(action.equals("notify") ? "message" : "title").asText("").replace("{task}", taskTitle);
        switch (action) {
            case "create_task" -> { if (text.isBlank()) throw new IllegalStateException("No title set"); jdbc.sql("insert into tasks(workspace_id, title, custom_fields, created_by) values (?,?,'{\"automation\":\"true\"}'::jsonb,?)").param(ws).param(clip(text, 200)).param(owner).update(); return "Created task"; }
            case "notify" -> { jdbc.sql("insert into notifications(user_id, workspace_id, kind, title, body, ref_type, ref_id, fire_at, dedupe_key) values (?,?,'automation',?,?,'task',?,now(),?) on conflict do nothing").param(owner).param(ws).param(clip(text.isBlank() ? taskTitle : text, 200)).param("Automation rule").param(taskId).param("auto:" + taskId + ":" + text.hashCode()).update(); return "Notified"; }
            case "webhook" -> {
                var uri = UrlGuard.check(p.path("url").asText(""), false, false);
                String body = mapper.writeValueAsString(Map.of("event", "lifeos.automation", "task", Map.of("id", taskId, "title", taskTitle)));
                var r = http.send(HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(8)).header("Content-Type", "application/json").header("User-Agent", "Livoriyo").POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.discarding());
                if (r.statusCode() >= 300) throw new IllegalStateException("Webhook answered HTTP " + r.statusCode()); return "Webhook sent";
            }
            default -> throw new IllegalStateException("Unknown action");
        }
    }
    private JsonNode parse(Object o) { try { return mapper.readTree(String.valueOf(o)); } catch (Exception e) { return mapper.createObjectNode(); } }
    private static String clip(String s) { return clip(s, 300); }
    private static String clip(String s, int n) { return s == null ? "" : s.length() > n ? s.substring(0, n) : s; }
}
