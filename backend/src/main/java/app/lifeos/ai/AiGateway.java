package app.lifeos.ai;

import app.lifeos.common.ApiException;
import app.lifeos.common.Secrets;
import java.net.URI;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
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
        var all = jdbc.sql("select * from ai_providers where user_id = ? and enabled and ((model is not null and model <> '') or auto_model) order by priority, created_at").param(user).query().listOfRows();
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
                String[] used = new String[1]; var r = chatAuto(p, base, key, msgs, maxTokens, temperature, used);
                String model = used[0]; if (Boolean.TRUE.equals(p.get("auto_model")) && !model.equals(p.get("model"))) jdbc.sql("update ai_providers set model = ? where id = ?").param(model).param(pid).update();
                jdbc.sql("update ai_providers set last_ok_at = now(), last_error = null, cooldown_until = null where id = ?").param(pid).update();
                log(user, ws, withModel(p, model), task, detail, r.promptTokens(), r.completionTokens(), r.estimated(), true, null, (int) (System.currentTimeMillis() - t0));
                return new Reply(r.text(), name, model, "paid".equals(tier), r.promptTokens() + r.completionTokens());
            } catch (LlmClient.CallFailed e) {
                long rest = switch (e.kind) { case "auth" -> 600; case "rate_limited", "quota" -> e.retryAfterSec; case "bad_request", "not_found" -> 0; default -> Math.min(e.retryAfterSec, 120); };
                jdbc.sql("update ai_providers set last_error = ?, cooldown_until = case when ? > 0 then now() + make_interval(secs => ?) else cooldown_until end where id = ?").param(e.getMessage()).param(rest).param((double) rest).param(pid).update();
                log(user, ws, p, task, detail, 0, 0, false, false, e.kind, (int) (System.currentTimeMillis() - t0)); notes.add(name + ": " + e.getMessage());
            } catch (ApiException e) { notes.add(name + ": " + e.getMessage()); log(user, ws, p, task, detail, 0, 0, false, false, "blocked", 0);
            } catch (IllegalStateException e) { notes.add(name + ": " + e.getMessage()); log(user, ws, p, task, detail, 0, 0, false, false, "key", 0); }
        }
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "No AI provider could answer right now. " + String.join("; ", notes) + ". The rest of the app still works without AI.");
    }


    // Models offered by each provider, cached for 10 minutes so a model that has gone away is noticed without a lookup on every call.
    private final Map<UUID, Object[]> modelCache = new java.util.concurrent.ConcurrentHashMap<>();
    @SuppressWarnings("unchecked")
    private List<String> liveModels(UUID pid, String protocol, URI base, String key) {
        var c = modelCache.get(pid);
        if (c != null && ((Instant) c[0]).isAfter(Instant.now().minusSeconds(600))) return (List<String>) c[1];
        try { var l = llm.models(protocol, base, key); modelCache.put(pid, new Object[]{Instant.now(), l}); return l; } catch (RuntimeException e) { return c != null ? (List<String>) c[1] : List.of(); }
    }
    /** The model an auto provider should show: the current one while it is listed and nothing better is, otherwise the best listed. */
    static String upgrade(String preset, String current, List<String> live) {
        var ranked = AiSettingsController.rank(preset, live);
        if (ranked.isEmpty()) return current;
        return !current.isEmpty() && live.contains(current) && AiSettingsController.score(current) <= AiSettingsController.score(ranked.get(0)) ? current : ranked.get(0);
    }

    /** Keeps free and local providers on a good, still-offered model even when the app has not called them. Only lists models; no chat requests. */
    @Scheduled(fixedDelayString = "${lifeos.ai.model-refresh-ms:21600000}", initialDelayString = "${lifeos.ai.model-refresh-initial-ms:60000}")
    void refreshModels() {
        for (var p : jdbc.sql("select id, preset, protocol, base_url, api_key_enc, model, tier from ai_providers where enabled and auto_model and tier <> 'paid'").query().listOfRows()) {
            try {
                URI base = UrlGuard.check((String) p.get("base_url"), "local".equals(p.get("tier")), allowLocal);
                String key = p.get("api_key_enc") == null ? null : secrets.decrypt((String) p.get("api_key_enc"));
                String cur = p.get("model") == null ? "" : p.get("model").toString().trim();
                String next = upgrade((String) p.get("preset"), cur, liveModels((UUID) p.get("id"), (String) p.get("protocol"), base, key));
                if (!next.equals(cur)) jdbc.sql("update ai_providers set model = ?, last_error = null where id = ? and auto_model").param(next).param(p.get("id")).update();
            } catch (RuntimeException ignored) { /* one unreachable provider must not stop the others */ }
        }
    }

    /** Models to try for one provider, best first (at most 4). Fixed-model providers get just their model. */
    List<String> candidates(Map<String, Object> p, URI base, String key) {
        String cur = p.get("model") == null ? "" : p.get("model").toString().trim();
        if (!Boolean.TRUE.equals(p.get("auto_model"))) return cur.isEmpty() ? List.of() : List.of(cur);
        var live = liveModels((UUID) p.get("id"), (String) p.get("protocol"), base, key); var ranked = AiSettingsController.rank((String) p.get("preset"), live);
        var out = new LinkedHashSet<String>();
        if (!cur.isEmpty() && (live.isEmpty() || live.contains(cur)) && AiSettingsController.score(cur) < 100
            && (ranked.isEmpty() || AiSettingsController.score(cur) <= AiSettingsController.score(ranked.get(0)))) out.add(cur);   // keep the last model unless a better one is listed
        for (String m : ranked) { if (out.size() >= 4) break; out.add(m); }
        if (out.isEmpty() && !cur.isEmpty()) out.add(cur);
        return List.copyOf(out);
    }
    /** Tries the candidates in order; a model that is gone, rate limited or empty moves on to the next one, a bad key or a dead network stops at once. */
    private LlmClient.Result chatAuto(Map<String, Object> p, URI base, String key, List<LlmClient.Msg> msgs, int maxTokens, double temperature, String[] used) {
        var cands = candidates(p, base, key); if (cands.isEmpty()) throw new LlmClient.CallFailed(404, "not_found", "No model is available for this provider right now", 60);
        LlmClient.CallFailed last = null; var queue = new ArrayList<>(cands); boolean widened = Boolean.TRUE.equals(p.get("auto_model"));
        for (int i = 0; i < queue.size(); i++) {
            String m = queue.get(i);
            try { var r = llm.chat((String) p.get("protocol"), base, key, m, msgs, maxTokens, temperature); used[0] = m; return r; }
            catch (LlmClient.CallFailed e) {
                last = e; if (Set.of("auth", "timeout", "network", "interrupted").contains(e.kind)) break;
                // A hand-picked free or local model that has used up its allowance borrows the next free models for this request only.
                if (!widened && !"paid".equals(p.get("tier")) && Set.of("rate_limited", "quota").contains(e.kind)) { widened = true; queue.addAll(otherFree(p, base, key, m)); }
            }
        }
        throw last;
    }
    /** Up to three other chat models of the same free provider, best first. */
    List<String> otherFree(Map<String, Object> p, URI base, String key, String current) {
        return AiSettingsController.rank((String) p.get("preset"), liveModels((UUID) p.get("id"), (String) p.get("protocol"), base, key)).stream()
            .filter(x -> !x.equals(current) && AiSettingsController.score(x) < 100).limit(3).toList();
    }
    private static Map<String, Object> withModel(Map<String, Object> p, String model) { var copy = new HashMap<>(p); copy.put("model", model); return copy; }

    private void log(UUID user, UUID ws, Map<String, Object> p, String task, String detail, int pt, int ct, boolean est, boolean ok, String err, int ms) {
        Double cost = null; Object pin = p.get("price_in_per_m"), pout = p.get("price_out_per_m");
        if (ok && pin != null && pout != null) cost = ((java.math.BigDecimal) pin).doubleValue() * pt / 1e6 + ((java.math.BigDecimal) pout).doubleValue() * ct / 1e6;
        jdbc.sql("insert into ai_usage(user_id, workspace_id, provider_id, provider_name, model, task, detail, prompt_tokens, completion_tokens, estimated, ok, error_kind, latency_ms, cost_estimate) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
            .param(user).param(ws).param(p.get("id")).param(p.get("name")).param(p.get("model")).param(task).param(detail).param(pt).param(ct).param(est).param(ok).param(err).param(ms).param(cost).update();
    }
}
