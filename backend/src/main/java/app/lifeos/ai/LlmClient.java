package app.lifeos.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import org.springframework.stereotype.Component;

/** Minimal HTTP adapters for OpenAI-compatible and Anthropic endpoints. No redirects are followed (SSRF), responses are size-capped, keys are never logged. */
@Component
public class LlmClient {
    public record Msg(String role, String content) {}
    record Result(String text, int promptTokens, int completionTokens, boolean estimated) {}
    static class CallFailed extends RuntimeException { final int status; final String kind; final long retryAfterSec; CallFailed(int status, String kind, String message, long retryAfterSec) { super(message); this.status = status; this.kind = kind; this.retryAfterSec = retryAfterSec; } }
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).followRedirects(HttpClient.Redirect.NEVER).build();
    private final ObjectMapper mapper = new ObjectMapper();
    private static final int MAX_BODY = 2_000_000;

    Result chat(String protocol, URI base, String key, String model, List<Msg> msgs, int maxTokens, double temperature) {
        try {
            String body; HttpRequest.Builder rb;
            if (protocol.equals("anthropic")) {
                var m = new LinkedHashMap<String, Object>(); m.put("model", model); m.put("max_tokens", maxTokens); m.put("temperature", temperature);
                String sys = msgs.stream().filter(x -> x.role().equals("system")).map(Msg::content).reduce((a, b) -> a + "\n\n" + b).orElse(null); if (sys != null) m.put("system", sys);
                m.put("messages", msgs.stream().filter(x -> !x.role().equals("system")).map(x -> Map.of("role", x.role(), "content", x.content())).toList());
                body = mapper.writeValueAsString(m);
                rb = HttpRequest.newBuilder(join(base, "/v1/messages")).header("x-api-key", key).header("anthropic-version", "2023-06-01");
            } else {
                body = mapper.writeValueAsString(Map.of("model", model, "messages", msgs.stream().map(x -> Map.of("role", x.role(), "content", x.content())).toList(), "max_tokens", maxTokens, "temperature", temperature));
                rb = HttpRequest.newBuilder(join(base, "/chat/completions")); if (key != null && !key.isBlank()) rb.header("Authorization", "Bearer " + key); rb.header("X-Title", "Livoriyo");
            }
            HttpResponse<byte[]> r = http.send(rb.timeout(Duration.ofSeconds(90)).header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofByteArray());
            check(r);
            JsonNode j = mapper.readTree(r.body()); String text; int pt = 0, ct = 0;
            if (protocol.equals("anthropic")) { StringBuilder sb = new StringBuilder(); for (JsonNode c : j.path("content")) if ("text".equals(c.path("type").asText())) sb.append(c.path("text").asText()); text = sb.toString(); pt = j.path("usage").path("input_tokens").asInt(0); ct = j.path("usage").path("output_tokens").asInt(0); }
            else { text = j.path("choices").path(0).path("message").path("content").asText(""); pt = j.path("usage").path("prompt_tokens").asInt(0); ct = j.path("usage").path("completion_tokens").asInt(0); }
            if (text.isBlank()) {
                boolean thinking = !j.path("choices").path(0).path("message").path("reasoning").asText("").isBlank() || !j.path("choices").path(0).path("message").path("reasoning_content").asText("").isBlank() || "length".equals(j.path("choices").path(0).path("finish_reason").asText(""));
                throw new CallFailed(502, "empty", thinking ? "The model used its whole answer budget thinking and sent no text. Choose a non-reasoning model, for example llama-3.3-70b-versatile on Groq" : "The provider returned an empty answer", 30);
            }
            boolean est = pt == 0 && ct == 0; if (est) { pt = msgs.stream().mapToInt(x -> x.content().length()).sum() / 4; ct = text.length() / 4; }
            return new Result(text.strip(), pt, ct, est);
        } catch (CallFailed e) { throw e; }
        catch (java.net.http.HttpTimeoutException e) { throw new CallFailed(504, "timeout", "The provider took too long to answer", 30); }
        catch (IOException e) { throw new CallFailed(503, "network", "Could not reach the provider", 30); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new CallFailed(503, "interrupted", "Interrupted", 5); }
    }

    List<String> models(String protocol, URI base, String key) {
        try {
            HttpRequest.Builder rb = protocol.equals("anthropic") ? HttpRequest.newBuilder(join(base, "/v1/models")).header("x-api-key", key).header("anthropic-version", "2023-06-01") : HttpRequest.newBuilder(join(base, "/models"));
            if (!protocol.equals("anthropic") && key != null && !key.isBlank()) rb.header("Authorization", "Bearer " + key);
            HttpResponse<byte[]> r = http.send(rb.timeout(Duration.ofSeconds(15)).GET().build(), HttpResponse.BodyHandlers.ofByteArray()); check(r);
            JsonNode j = mapper.readTree(r.body()); JsonNode arr = j.has("data") ? j.get("data") : j.has("models") ? j.get("models") : j; List<String> out = new ArrayList<>();
            if (arr.isArray()) for (JsonNode m : arr) { String id = m.has("id") ? m.get("id").asText() : m.path("name").asText(""); if (id.startsWith("models/")) id = id.substring(7); if (!id.isBlank() && out.size() < 400) out.add(id); }
            return out;
        } catch (CallFailed e) { throw e; } catch (java.net.http.HttpTimeoutException e) { throw new CallFailed(504, "timeout", "The provider took too long to answer", 30); } catch (IOException e) { throw new CallFailed(503, "network", "Could not reach the provider", 30); } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new CallFailed(503, "interrupted", "Interrupted", 5); }
    }

    private void check(HttpResponse<byte[]> r) {
        int s = r.statusCode(); if (s >= 200 && s < 300) { if (r.body().length > MAX_BODY) throw new CallFailed(502, "too_large", "Response too large", 30); return; }
        long retry = r.headers().firstValue("retry-after").map(v -> { try { return Long.parseLong(v.trim()); } catch (Exception e) { return 60L; } }).orElse(60L);
        String kind = s == 429 ? "rate_limited" : s == 401 || s == 403 ? "auth" : s == 404 ? "not_found" : s >= 500 ? "server" : s == 402 ? "quota" : "bad_request";
        String msg = switch (kind) { case "rate_limited" -> "Rate limited by the provider"; case "auth" -> "The provider rejected the key"; case "not_found" -> "Model or endpoint not found"; case "quota" -> "Quota or credit exhausted"; case "server" -> "The provider had a server error"; default -> "The provider rejected the request (HTTP " + s + ")"; };
        throw new CallFailed(s, kind, msg, Math.min(Math.max(retry, 5), 900));
    }
    private static URI join(URI base, String path) { String b = base.toString(); while (b.endsWith("/")) b = b.substring(0, b.length() - 1); if (path.startsWith("/v1/") && b.endsWith("/v1")) b = b.substring(0, b.length() - 3); return URI.create(b + path); }
}
