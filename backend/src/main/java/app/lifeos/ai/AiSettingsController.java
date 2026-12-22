package app.lifeos.ai;

import app.lifeos.common.*;
import java.net.URI;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** AI settings, provider management, catalogue of free providers, connection tests and the activity log. All per user. Keys are write-only. */
@RestController
@RequestMapping("/api/v1/me/ai")
public class AiSettingsController {
    private final JdbcClient jdbc; private final AiGateway gateway; private final Secrets secrets; private final LlmClient llm; private final boolean allowLocal;
    public AiSettingsController(JdbcClient jdbc, AiGateway gateway, Secrets secrets, LlmClient llm, @Value("${lifeos.ai.allow-local:true}") boolean allowLocal) { this.jdbc = jdbc; this.gateway = gateway; this.secrets = secrets; this.llm = llm; this.allowLocal = allowLocal; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    static final Set<String> MODES = Set.of("free_first", "local_only", "balanced", "premium", "manual", "child_safe"), MODULES = Set.of("chat", "companion", "plan-day", "weekly-summary", "decompose", "extract-actions");
    private static final List<String> SETTING_BOOLS = List.of("paid_fallback", "ctx_notes", "ctx_journal", "ctx_finance", "ctx_contacts", "ctx_wellbeing");

    @GetMapping
    Map<String, Object> settings(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); Map<String, Object> s = Crud.rows(List.of(gateway.settings(u))).get(0); s.remove("userId");
        Map<String, Object> usage = Crud.rows(jdbc.sql("select count(*) filter (where created_at >= date_trunc('day', now())) requests_today, coalesce(sum(prompt_tokens + completion_tokens) filter (where created_at >= date_trunc('month', now())),0) tokens_month, coalesce(sum(cost_estimate) filter (where created_at >= date_trunc('month', now())),0) cost_month from ai_usage where user_id = ?").param(u).query().listOfRows()).get(0);
        try { s.put("moduleModes", new com.fasterxml.jackson.databind.ObjectMapper().readValue(String.valueOf(gateway.settings(u).get("module_modes")), Map.class)); } catch (Exception e) { s.put("moduleModes", Map.of()); }
        s.put("usage", usage); return s;
    }
    @PutMapping
    Map<String, Object> save(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); gateway.settings(u);
        if (b.containsKey("enabled")) { boolean on = Boolean.TRUE.equals(b.get("enabled")); jdbc.sql("update ai_settings set enabled = ?, consent_at = case when ? and consent_at is null then now() else consent_at end where user_id = ?").param(on).param(on).param(u).update(); }
        if (b.get("mode") != null) { String m = b.get("mode").toString(); if (!List.of("free_first", "paid_first").contains(m)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown mode"); jdbc.sql("update ai_settings set mode = ? where user_id = ?").param(m).param(u).update(); }
        if (b.get("usageMode") != null) { String m = b.get("usageMode").toString(); if (!MODES.contains(m)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown usage mode"); if ("premium".equals(m)) { double cap = b.get("monthlyCostLimitUsd") != null ? Double.parseDouble(b.get("monthlyCostLimitUsd").toString()) : jdbc.sql("select monthly_cost_limit_usd from ai_settings where user_id = ?").param(u).query(Double.class).single(); if (cap <= 0) throw new ApiException(HttpStatus.BAD_REQUEST, "Set a monthly budget above 0 first; premium mode never spends without one."); } jdbc.sql("update ai_settings set usage_mode = ? where user_id = ?").param(m).param(u).update(); }
        if (b.get("monthlyCostLimitUsd") != null) { double v; try { v = Double.parseDouble(b.get("monthlyCostLimitUsd").toString()); } catch (NumberFormatException e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Budget must be a number"); } if (v < 0 || v > 100000) throw new ApiException(HttpStatus.BAD_REQUEST, "Budget must be 0-100000"); jdbc.sql("update ai_settings set monthly_cost_limit_usd = ? where user_id = ?").param(v).param(u).update(); }
        if (b.containsKey("manualProviderId")) { Object v = b.get("manualProviderId"); UUID pid = v == null || v.toString().isBlank() ? null : UUID.fromString(v.toString()); if (pid != null && jdbc.sql("select count(*) from ai_providers where id = ? and user_id = ?").param(pid).param(u).query(Long.class).single() == 0) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown provider"); jdbc.sql("update ai_settings set manual_provider_id = ? where user_id = ?").param(pid).param(u).update(); }
        if (b.get("moduleModes") instanceof Map<?, ?> mm) { Map<String, String> clean = new LinkedHashMap<>(); for (var e : mm.entrySet()) { String k = String.valueOf(e.getKey()), v = String.valueOf(e.getValue()); if (!MODULES.contains(k) || !MODES.contains(v)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown module or mode"); clean.put(k, v); } try { jdbc.sql("update ai_settings set module_modes = ?::jsonb where user_id = ?").param(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(clean)).param(u).update(); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid module modes"); } }
        for (String k : SETTING_BOOLS) if (b.containsKey(Crud.camel(k))) jdbc.sql("update ai_settings set " + k + " = ? where user_id = ?").param(Boolean.TRUE.equals(b.get(Crud.camel(k)))).param(u).update();
        if (b.get("dailyRequestLimit") != null) jdbc.sql("update ai_settings set daily_request_limit = ? where user_id = ?").param(Math.max(0, Math.min(100000, Integer.parseInt(b.get("dailyRequestLimit").toString())))).param(u).update();
        if (b.get("monthlyTokenLimit") != null) jdbc.sql("update ai_settings set monthly_token_limit = ? where user_id = ?").param(Math.max(0L, Long.parseLong(b.get("monthlyTokenLimit").toString()))).param(u).update();
        jdbc.sql("update ai_settings set updated_at = now() where user_id = ?").param(u).update();
        return settings(j);
    }

    /** Free (and paid) providers you can connect, with where to get a key. Providers that need no key are checked live. */
    @GetMapping("/catalog")
    List<Map<String, Object>> catalog(@AuthenticationPrincipal Jwt j, @RequestParam(defaultValue = "false") boolean check) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (var p : AiCatalog.ALL) {
            Map<String, Object> m = new LinkedHashMap<>(); m.put("id", p.id()); m.put("name", p.name()); m.put("protocol", p.protocol()); m.put("baseUrl", p.baseUrl()); m.put("tier", p.tier()); m.put("needsKey", p.needsKey()); m.put("keyUrl", p.keyUrl()); m.put("note", p.note()); m.put("publicService", p.publicService()); m.put("model", p.model());
            if (check && !p.needsKey() && !p.id().equals("custom")) { try { m.put("reachable", !llm.models(p.protocol(), UrlGuard.check(p.baseUrl(), p.tier().equals("local"), allowLocal), null).isEmpty() || p.publicService()); } catch (Exception e) { m.put("reachable", false); } }
            out.add(m);
        }
        return out;
    }

    @GetMapping("/providers")
    List<Map<String, Object>> providers(@AuthenticationPrincipal Jwt j) {
        return Crud.rows(jdbc.sql("select id, preset, name, protocol, base_url, key_hint, api_key_enc is not null has_key, model, auto_model, tier, priority, enabled, price_in_per_m, price_out_per_m, last_ok_at, last_error, cooldown_until from ai_providers where user_id = ? order by (tier = 'paid'), priority, created_at").param(uid(j)).query().listOfRows());
    }

    @PostMapping("/providers")
    Map<String, Object> add(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); if (jdbc.sql("select count(*) from ai_providers where user_id = ?").param(u).query(Long.class).single() >= 20) throw new ApiException(HttpStatus.BAD_REQUEST, "At most 20 providers");
        String preset = String.valueOf(b.getOrDefault("preset", "custom")); var p = AiCatalog.find(preset).orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Unknown provider preset"));
        String tier = b.get("tier") != null ? b.get("tier").toString() : p.tier(); if (!List.of("free", "paid", "local").contains(tier)) throw new ApiException(HttpStatus.BAD_REQUEST, "tier must be free, paid or local");
        if (preset.equals("ollama")) tier = "local"; String base = b.get("baseUrl") != null ? b.get("baseUrl").toString().trim() : p.baseUrl();
        URI uri = UrlGuard.check(base, "local".equals(tier), allowLocal); String key = b.get("apiKey") == null ? "" : b.get("apiKey").toString().trim();
        if (p.needsKey() && key.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "This provider needs an API key. Use the link to get one.");
        if (key.length() > 500) throw new ApiException(HttpStatus.BAD_REQUEST, "Key looks wrong");
        String name = b.get("name") != null && !b.get("name").toString().isBlank() ? b.get("name").toString().trim() : p.name(); boolean handPicked = b.get("model") != null && !b.get("model").toString().isBlank(); String model = b.get("model") == null ? p.model() : b.get("model").toString().trim();
        if (model.isEmpty()) { try { model = pick(preset, llm.models(p.protocol(), uri, key.isEmpty() ? null : key)); } catch (Exception e) { model = ""; } }
        int prio = b.get("priority") != null ? Integer.parseInt(b.get("priority").toString()) : (int) (jdbc.sql("select coalesce(max(priority),0) + 10 from ai_providers where user_id = ?").param(u).query(Long.class).single().longValue());
        UUID id = jdbc.sql("insert into ai_providers(user_id, preset, name, protocol, base_url, api_key_enc, key_hint, model, tier, priority, auto_model) values (?,?,?,?,?,?,?,?,?,?,?) returning id")
            .param(u).param(preset).param(name).param(p.protocol()).param(uri.toString()).param(key.isEmpty() ? null : secrets.encrypt(key)).param(key.isEmpty() ? null : "…" + key.substring(Math.max(0, key.length() - 4))).param(model).param(tier).param(prio).param(!handPicked && !"paid".equals(tier)).query(UUID.class).single();
        return Map.of("id", id, "model", model);
    }

    @PatchMapping("/providers/{id}")
    void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var cur = jdbc.sql("select tier, base_url from ai_providers where id = ? and user_id = ?").param(id).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Provider"));
        String tier = b.get("tier") != null ? b.get("tier").toString() : (String) cur.get("tier"); if (!List.of("free", "paid", "local").contains(tier)) throw new ApiException(HttpStatus.BAD_REQUEST, "tier must be free, paid or local");
        String base = b.get("baseUrl") != null ? UrlGuard.check(b.get("baseUrl").toString(), "local".equals(tier), allowLocal).toString() : (String) cur.get("base_url");
        if (b.get("apiKey") != null && !b.get("apiKey").toString().isBlank()) { String k = b.get("apiKey").toString().trim(); if (k.length() > 500) throw new ApiException(HttpStatus.BAD_REQUEST, "Key looks wrong"); jdbc.sql("update ai_providers set api_key_enc = ?, key_hint = ?, cooldown_until = null, last_error = null where id = ?").param(secrets.encrypt(k)).param("…" + k.substring(Math.max(0, k.length() - 4))).param(id).update(); }
        jdbc.sql("update ai_providers set tier = ?, base_url = ? where id = ?").param(tier).param(base).param(id).update();
        List<String> cols = List.of("name:text", "model:text", "auto_model:boolean", "priority:int", "enabled:boolean", "price_in_per_m:numeric", "price_out_per_m:numeric");
        if (cols.stream().anyMatch(c -> b.containsKey(Crud.camel(c.split(":")[0])))) Crud.update(jdbc, "ai_providers", "id = :id and user_id = :u", Map.of("id", id, "u", u), cols, b, null);
    }
    @DeleteMapping("/providers/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { if (jdbc.sql("delete from ai_providers where id = ? and user_id = ?").param(id).param(uid(j)).update() == 0) throw ApiException.notFound("Provider"); }

    private Map<String, Object> load(UUID u, UUID id) { return jdbc.sql("select * from ai_providers where id = ? and user_id = ?").param(id).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Provider")); }

    /** Models offered by the provider (for the model picker). */
    @GetMapping("/providers/{id}/models")
    List<String> models(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        var p = load(uid(j), id);
        try { var all = llm.models((String) p.get("protocol"), UrlGuard.check((String) p.get("base_url"), "local".equals(p.get("tier")), allowLocal), p.get("api_key_enc") == null ? null : secrets.decrypt((String) p.get("api_key_enc")));
            return "openrouter".equals(p.get("preset")) && !"paid".equals(p.get("tier")) ? all.stream().filter(m -> m.endsWith(":free")).toList() : all;
        } catch (LlmClient.CallFailed e) { throw new ApiException(HttpStatus.BAD_GATEWAY, e.getMessage()); }
    }


    /** Finds the best model that answers right now: lists the provider's models, tries the best few in order, keeps the first that works. */
    @PostMapping("/providers/{id}/auto-select")
    Map<String, Object> autoSelect(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = uid(j); var p = load(u, id); List<String> tried = new ArrayList<>();
        try {
            var base = UrlGuard.check((String) p.get("base_url"), "local".equals(p.get("tier")), allowLocal); String key = p.get("api_key_enc") == null ? null : secrets.decrypt((String) p.get("api_key_enc"));
            var ranked = rank((String) p.get("preset"), llm.models((String) p.get("protocol"), base, key));
            if (ranked.isEmpty()) return Map.of("ok", false, "message", "The provider lists no chat models for this key", "tried", tried);
            for (String m : ranked.subList(0, Math.min(6, ranked.size()))) {
                try { llm.chat((String) p.get("protocol"), base, key, m, List.of(new LlmClient.Msg("user", "Reply with the single word: OK")), 16, 0);
                    jdbc.sql("update ai_providers set model = ?, auto_model = true, last_ok_at = now(), last_error = null, cooldown_until = null where id = ?").param(m).param(id).update();
                    return Map.of("ok", true, "model", m, "message", "Using " + m, "tried", tried);
                } catch (LlmClient.CallFailed e) { tried.add(m + ": " + e.getMessage()); if (List.of("auth", "timeout", "network", "interrupted").contains(e.kind)) break; }
            }
            return Map.of("ok", false, "message", "None of the models tried answered. " + (tried.isEmpty() ? "" : tried.get(tried.size() - 1)), "tried", tried);
        } catch (LlmClient.CallFailed e) { return Map.of("ok", false, "message", e.getMessage(), "tried", tried); }
        catch (ApiException | IllegalStateException e) { return Map.of("ok", false, "message", e.getMessage(), "tried", tried); }
    }

    /** One tiny request to confirm the key and model work. Does not count against your limits but is logged. */
    @PostMapping("/providers/{id}/test")
    Map<String, Object> test(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = uid(j); var p = load(u, id); long t0 = System.currentTimeMillis();
        if (p.get("model") == null || p.get("model").toString().isBlank()) return Map.of("ok", false, "message", "Choose a model first");
        try { var r = llm.chat((String) p.get("protocol"), UrlGuard.check((String) p.get("base_url"), "local".equals(p.get("tier")), allowLocal), p.get("api_key_enc") == null ? null : secrets.decrypt((String) p.get("api_key_enc")), (String) p.get("model"), List.of(new LlmClient.Msg("user", "Reply with the single word: OK")), 16, 0);
            jdbc.sql("update ai_providers set last_ok_at = now(), last_error = null, cooldown_until = null where id = ?").param(id).update(); return Map.of("ok", true, "message", "Works", "latencyMs", System.currentTimeMillis() - t0);
        } catch (LlmClient.CallFailed e) { jdbc.sql("update ai_providers set last_error = ? where id = ?").param(e.getMessage()).param(id).update(); return Map.of("ok", false, "message", e.getMessage()); }
        catch (ApiException | IllegalStateException e) { return Map.of("ok", false, "message", e.getMessage()); }
    }

    @GetMapping("/activity")
    List<Map<String, Object>> activity(@AuthenticationPrincipal Jwt j, @RequestParam(defaultValue = "50") int limit) {
        return Crud.rows(jdbc.sql("select id, created_at, task, detail, provider_name, model, prompt_tokens, completion_tokens, estimated, ok, error_kind, latency_ms, cost_estimate from ai_usage where user_id = ? order by created_at desc limit ?").param(uid(j)).param(Math.max(1, Math.min(limit, 500))).query().listOfRows());
    }
    @DeleteMapping("/activity") void clear(@AuthenticationPrincipal Jwt j) { jdbc.sql("delete from ai_usage where user_id = ?").param(uid(j)).update(); jdbc.sql("delete from ai_cache where user_id = ?").param(uid(j)).update(); }

    /** Plain chat models first. "Thinking" models (gpt-oss, qwen3, r1...) spend the answer budget on hidden reasoning and can come back empty, so they go last. */
    static final List<Pattern> PREF = List.of(Pattern.compile("llama[-_ ]?3\\.3.*70b|llama-3\\.3"), Pattern.compile("llama.*70b"), Pattern.compile("llama.*(8b|instruct)"), Pattern.compile("gemini.*flash"), Pattern.compile("mistral-(small|medium)"), Pattern.compile("llama"), Pattern.compile("."));
    static final Pattern THINKING = Pattern.compile("(gpt-oss|qwen3|qwq|deepseek-r1|-r1\\b|reasoning|thinking|(^|[-/_:.])o[134]([-_:.]|$))");
    /** Small or single-language models: only used when nothing better is listed. */
    static final Pattern WEAK = Pattern.compile("(allam|tiny|compound|[-_:]1b\\b|[-_:]2b\\b)");
    static int score(String model) { String x = model.toLowerCase(); int base = PREF.size(); for (int i = 0; i < PREF.size(); i++) if (PREF.get(i).matcher(x).find()) { base = i; break; } return base + (WEAK.matcher(x).find() ? 50 : 0) + (THINKING.matcher(x).find() ? 100 : 0); }
    /** All usable chat models, best first. */
    static List<String> rank(String preset, List<String> models) {
        List<String> m = "openrouter".equals(preset) ? models.stream().filter(x -> x.endsWith(":free")).toList() : models;
        List<String> out = new ArrayList<>(m.stream().filter(x -> !x.matches("(?i).*(embed|whisper|tts|guard|moderation|vision-only|image|rerank|safeguard|orpheus).*")).toList());
        out.sort(Comparator.comparingInt(AiSettingsController::score)); return out;
    }
    static String pick(String preset, List<String> models) { var r = rank(preset, models); return r.isEmpty() ? "" : r.get(0); }
}
