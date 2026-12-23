package app.lifeos.health;

import app.lifeos.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Looks food up in Open Food Facts (ODbL; user-contributed, unchecked). Only the search words or barcode are sent, from the server,
 * never anything about the user. Their limits are per caller address and this server is one address, so calls are cached and capped here.
 */
@Component
public class FoodLookup {
    private final String base; private final boolean enabled;
    private final com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NORMAL).build();
    private final Map<String, List<Map<String, Object>>> cache = Collections.synchronizedMap(new LinkedHashMap<>(64, .75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, List<Map<String, Object>>> e) { return size() > 300; } });
    private final Deque<Long> searches = new ArrayDeque<>(), reads = new ArrayDeque<>();

    public FoodLookup(@Value("${FOOD_DB_URL:https://world.openfoodfacts.org}") String base, @Value("${FOOD_LOOKUP_ENABLED:true}") boolean enabled) { this.base = base; this.enabled = enabled; }

    private static final String FIELDS = "code,product_name,brands,nutriments,serving_quantity";

    public List<Map<String, Object>> search(String words) {
        String q = words == null ? "" : words.strip().toLowerCase(Locale.ROOT);
        if (q.length() < 2 || q.length() > 80) throw new ApiException(HttpStatus.BAD_REQUEST, "Type 2 to 80 letters");
        return lookup("s:" + q, "/cgi/search.pl?search_simple=1&action=process&json=1&page_size=15&fields=" + FIELDS + "&search_terms=" + URLEncoder.encode(q, StandardCharsets.UTF_8), searches, 8);
    }
    public List<Map<String, Object>> barcode(String code) {
        if (code == null || !code.matches("\\d{6,14}")) throw new ApiException(HttpStatus.BAD_REQUEST, "A barcode is 6 to 14 digits");
        return lookup("b:" + code, "/api/v2/product/" + code + ".json?fields=" + FIELDS, reads, 12);
    }

    private synchronized void allow(Deque<Long> q, int perMinute) {
        long now = System.currentTimeMillis(); while (!q.isEmpty() && q.peekFirst() < now - 60_000) q.pollFirst();
        if (q.size() >= perMinute) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Food search is busy. Try again in a minute, or type it in.");
        q.addLast(now);
    }

    private List<Map<String, Object>> lookup(String key, String path, Deque<Long> limit, int perMinute) {
        if (!enabled) throw new ApiException(HttpStatus.CONFLICT, "Food search is turned off on this server");
        var hit = cache.get(key); if (hit != null) return hit;
        allow(limit, perMinute);
        try {
            var res = http.send(HttpRequest.newBuilder(URI.create(base + path)).timeout(Duration.ofSeconds(12))
                    .header("User-Agent", "Livoriyo/1.0 (https://github.com/hemanth198047/LifeOS)").build(), HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() == 404) return List.of();
            if (res.statusCode() != 200) throw new ApiException(HttpStatus.BAD_GATEWAY, "The food database did not answer. Type it in instead.");
            var out = parse(json.readTree(res.body())); cache.put(key, out); return out;
        } catch (java.io.IOException e) { throw new ApiException(HttpStatus.BAD_GATEWAY, "Could not reach the food database. Type it in instead.");
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new ApiException(HttpStatus.BAD_GATEWAY, "Interrupted"); }
    }

    /** Values are per 100 g or 100 ml, as the database gives them; missing ones stay empty. */
    static List<Map<String, Object>> parse(JsonNode root) {
        List<Map<String, Object>> out = new ArrayList<>(); List<JsonNode> items = new ArrayList<>();
        if (root.has("products")) root.get("products").forEach(items::add); else if (root.has("product")) items.add(root.get("product"));
        for (JsonNode p : items) {
            String name = p.path("product_name").asText("").strip(); if (name.isEmpty()) continue;
            String brand = p.path("brands").asText("").split(",")[0].strip(); JsonNode n = p.path("nutriments");
            Map<String, Object> m = new LinkedHashMap<>();
            String full = brand.isEmpty() ? name : name + " (" + brand + ")"; m.put("name", full.length() > 200 ? full.substring(0, 200) : full);
            m.put("kcal", value(n, "energy-kcal_100g")); m.put("proteinG", value(n, "proteins_100g")); m.put("carbsG", value(n, "carbohydrates_100g"));
            m.put("fatG", value(n, "fat_100g")); m.put("fibreG", value(n, "fiber_100g"));
            double serving = p.path("serving_quantity").asDouble(0); m.put("servingG", serving > 0 && serving < 5000 ? serving : null);
            out.add(m);
        }
        return out;
    }
    private static Double value(JsonNode n, String k) { JsonNode v = n.path(k); if (v.isMissingNode() || v.isNull()) return null; double d = v.asDouble(-1); return d < 0 || d > 1000 ? null : Math.round(d * 10) / 10.0; }
}
