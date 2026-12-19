package app.lifeos.ai;

import app.lifeos.common.ApiException;
import app.lifeos.common.Secrets;
import java.net.URI;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Chooses a provider for each request: your free providers first (by priority), skipping any in cooldown, falling through on rate limits or outages.
 * Paid providers are used first only when you ask for full power or set paid-first, and as a last resort only if you enabled paid fallback.
 * Usage is logged without prompt or response text.
 */
@Service
public class AiGateway {
    public record Reply(String text, String provider, String model, boolean paid, int tokens) {}
    private final JdbcClient jdbc; private final Secrets secrets; private final LlmClient llm; private final boolean allowLocal;
    public AiGateway(JdbcClient jdbc, Secrets secrets, LlmClient llm, @Value("${lifeos.ai.allow-local:true}") boolean allowLocal) { this.jdbc = jdbc; this.secrets = secrets; this.llm = llm; this.allowLocal = allowLocal; }

    public Map<String, Object> settings(UUID user) {
        jdbc.sql("insert into ai_settings(user_id) values (?) on conflict do nothing").param(user).update();
        return jdbc.sql("select * from ai_settings where user_id = ?").param(user).query().listOfRows().get(0);
    }
    /** Usage mode for one feature: a per-feature override, else the account mode. Safe-mode accounts are always child_safe. */
    public String effectiveMode(UUID user, Map<String, Object> s, String task) {
        if (app.lifeos.experience.ExperienceController.safeMode(jdbc, user)) return "child_safe";
        try { var m = new com.fasterxml.jackson.databind.ObjectMapper().readTree(String.valueOf(s.get("module_modes"))); if (task != null && m.hasNonNull(task)) return m.get(task).asText(); } catch (Exception ignored) { /* fall through */ }
        return String.valueOf(s.getOrDefault("usage_mode", "free_first"));
    }
    public boolean enabled(UUID user) { return Boolean.TRUE.equals(settings(user).get("enabled")); }

    /** Runs a chat completion through the provider chain. Throws 409 when AI is off, 429 over your limits, 503 when nothing is available. */
    public Reply complete(UUID user, UUID ws, String task, String detail, List<LlmClient.Msg> msgs, int maxTokens, double temperature, boolean power) {
        var gl = app.lifeos.family.Guardian.of(jdbc, user); if (!gl.aiAllowed()) throw app.lifeos.family.Guardian.blocked("the AI helper");
        var s = settings(user); if (!Boolean.TRUE.equals(s.get("enabled"))) throw new ApiException(HttpStatus.CONFLICT, "AI is turned off. Turn it on in Settings > AI if you want to use it.");
        long today = jdbc.sql("select count(*) from ai_usage where user_id = ? and created_at >= date_trunc('day', now())").param(user).query(Long.class).single();
        if (gl.aiDailyRequests() != null && today >= gl.aiDailyRequests()) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "You have used today's AI requests that your guardian allows (" + gl.aiDailyRequests() + "). More tomorrow.");
        if (today >= ((Number) s.get("daily_request_limit")).longValue()) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Daily AI request limit reached (" + s.get("daily_request_limit") + "). Raise it in Settings > AI.");
        long cap = ((Number) s.get("monthly_token_limit")).longValue();
        if (cap > 0 && jdbc.sql("select coalesce(sum(prompt_tokens + completion_tokens),0) from ai_usage where user_id = ? and created_at >= date_trunc('month', now())").param(user).query(Long.class).single() >= cap) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Monthly AI token limit reached. Raise it in Settings > AI.");
        var all = jdbc.sql("select * from ai_providers where user_id = ? and enabled and model is not null and model <> '' order by priority, created_at").param(user).query().listOfRows();
        List<String> notes = new ArrayList<>();
        String mode = effectiveMode(user, s, task); boolean safe = "child_safe".equals(mode) || app.lifeos.experience.ExperienceController.safeMode(jdbc, user);
        if (safe) {   // ALIVE safe mode: local or no-training, non-public providers only
            Set<String> risky = Set.of("pollinations", "llm7", "gemini", "openrouter");
            all = all.stream().filter(p -> "local".equals(p.get("tier")) || !risky.contains(String.valueOf(p.get("preset")))).toList();
        }
        List<Map<String, Object>> local = all.stream().filter(p -> "local".equals(p.get("tier"))).toList(), free = all.stream().filter(p -> !"paid".equals(p.get("tier"))).toList(), paid = all.stream().filter(p -> "paid".equals(p.get("tier"))).toList();
        double budget = ((Number) s.get("monthly_cost_limit_usd")).doubleValue();
        double spent = jdbc.sql("select coalesce(sum(cost_estimate),0) from ai_usage where user_id = ? and created_at >= date_trunc('month', now())").param(user).query(Double.class).single();
        boolean overBudget = budget > 0 && spent >= budget, capSet = budget > 0;
        List<Map<String, Object>> paidOk = overBudget ? List.of() : paid; if (overBudget && !paid.isEmpty()) notes.add("monthly AI budget of $" + budget + " reached, paid providers paused");
        List<Map<String, Object>> chain = new ArrayList<>();
        switch (mode) {
            case "local_only" -> chain.addAll(local);
            case "child_safe" -> chain.addAll(free);   // never paid
            case "balanced" -> { chain.addAll(local); chain.addAll(free.stream().filter(p -> !local.contains(p)).toList()); if (capSet) chain.addAll(paidOk); else if (!paid.isEmpty()) notes.add("balanced mode uses paid providers only after you set a monthly budget"); }
            case "premium" -> { if (capSet) chain.addAll(paidOk); else if (!paid.isEmpty()) notes.add("premium mode needs a monthly budget above 0 before any paid provider is used"); chain.addAll(free); }
            case "manual" -> { Object mp = s.get("manual_provider_id"); chain.addAll(all.stream().filter(p -> p.get("id").equals(mp)).filter(p -> !"paid".equals(p.get("tier")) || !overBudget).toList()); }
            default -> {   // free_first, and the older paid_first / paid_fallback / full-power switches
                boolean paidFirst = power || "paid_first".equals(s.get("mode"));
                if (paidFirst) { chain.addAll(paidOk); chain.addAll(free); } else { chain.addAll(free); if (Boolean.TRUE.equals(s.get("paid_fallback"))) chain.addAll(paidOk); }
            }
        }
        if (chain.isEmpty()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, all.isEmpty() ? "No AI provider is set up. Add a free one in Settings > AI." : "No provider fits your AI usage mode (" + mode.replace('_', ' ') + ") for this request. " + String.join("; ", notes) + ". Check Settings > AI.");
        Instant now = Instant.now();
        for (var p : chain) {
            UUID pid = (UUID) p.get("id"); String name = (String) p.get("name"); Timestamp cd = (Timestamp) p.get("cooldown_until");
            if (cd != null && cd.toInstant().isAfter(now)) { notes.add(name + ": resting until " + cd.toInstant().atZone(java.time.ZoneOffset.UTC).toLocalTime().withNano(0) + " UTC"); continue; }
            long t0 = System.currentTimeMillis(); String tier = (String) p.get("tier");
            try {
                URI base = UrlGuard.check((String) p.get("base_url"), "local".equals(tier), allowLocal);
                String key = p.get("api_key_enc") == null ? null : secrets.decrypt((String) p.get("api_key_enc"));
                var r = llm.chat((String) p.get("protocol"), base, key, (String) p.get("model"), msgs, maxTokens, temperature);
                jdbc.sql("update ai_providers set last_ok_at = now(), last_error = null, cooldown_until = null where id = ?").param(pid).update();
                log(user, ws, p, task, detail, r.promptTokens(), r.completionTokens(), r.estimated(), true, null, (int) (System.currentTimeMillis() - t0));
                return new Reply(r.text(), name, (String) p.get("model"), "paid".equals(tier), r.promptTokens() + r.completionTokens());
            } catch (LlmClient.CallFailed e) {
                long rest = switch (e.kind) { case "auth" -> 600; case "rate_limited", "quota" -> e.retryAfterSec; case "bad_request", "not_found" -> 0; default -> Math.min(e.retryAfterSec, 120); };
                jdbc.sql("update ai_providers set last_error = ?, cooldown_until = case when ? > 0 then now() + make_interval(secs => ?) else cooldown_until end where id = ?").param(e.getMessage()).param(rest).param((double) rest).param(pid).update();
                log(user, ws, p, task, detail, 0, 0, false, false, e.kind, (int) (System.currentTimeMillis() - t0)); notes.add(name + ": " + e.getMessage());
            } catch (ApiException e) { notes.add(name + ": " + e.getMessage()); log(user, ws, p, task, detail, 0, 0, false, false, "blocked", 0);
            } catch (IllegalStateException e) { notes.add(name + ": " + e.getMessage()); log(user, ws, p, task, detail, 0, 0, false, false, "key", 0); }
        }
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "No AI provider could answer right now. " + String.join("; ", notes) + ". The rest of the app still works without AI.");
    }

    private void log(UUID user, UUID ws, Map<String, Object> p, String task, String detail, int pt, int ct, boolean est, boolean ok, String err, int ms) {
        Double cost = null; Object pin = p.get("price_in_per_m"), pout = p.get("price_out_per_m");
        if (ok && pin != null && pout != null) cost = ((java.math.BigDecimal) pin).doubleValue() * pt / 1e6 + ((java.math.BigDecimal) pout).doubleValue() * ct / 1e6;
        jdbc.sql("insert into ai_usage(user_id, workspace_id, provider_id, provider_name, model, task, detail, prompt_tokens, completion_tokens, estimated, ok, error_kind, latency_ms, cost_estimate) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
            .param(user).param(ws).param(p.get("id")).param(p.get("name")).param(p.get("model")).param(task).param(detail).param(pt).param(ct).param(est).param(ok).param(err).param(ms).param(cost).update();
    }
}
