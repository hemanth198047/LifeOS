package app.lifeos.learning;

import app.lifeos.ai.AiGateway;
import app.lifeos.ai.LlmClient;
import app.lifeos.common.ApiException;
import app.lifeos.experience.ExperienceController;
import app.lifeos.learning.ResourceSources.Res;
import app.lifeos.workspace.WorkspaceService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Date;
import java.time.Duration;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** ALIVE A9: resource discovery across official sources and the personal learning library. Links and metadata only. */
@RestController
@RequestMapping("/api/v1")
public class DiscoveryController {
    static final Set<String> TYPES = Set.of("article", "paper", "book", "video", "course", "interactive", "notes", "other");
    static final Set<String> ACCESS = Set.of("free", "open", "free_read", "free_registration", "preview", "paid", "unknown");
    static final Set<String> LISTS = Set.of("reading", "watch", "listen", "course", "reference");
    static final Set<String> STATUS = Set.of("saved", "in_progress", "done");
    static final Map<String, String> GROUPS = new LinkedHashMap<>() {{
        put("free", "Completely free"); put("open", "Openly licensed"); put("free_read", "Free to read"); put("free_registration", "Free with registration or borrowing"); put("preview", "Limited free preview"); put("paid", "Paid"); put("unknown", "Access not confirmed"); }};
    private final JdbcClient jdbc; private final AiGateway gateway; private final WorkspaceService workspaces; private final ObjectMapper om;
    private final ResourceSources.Cfg cfg;
    public DiscoveryController(JdbcClient jdbc, AiGateway gateway, WorkspaceService workspaces, ObjectMapper om,
                              @Value("${lifeos.resources.crossref-url:https://api.crossref.org}") String crossref,
                              @Value("${lifeos.resources.openlibrary-url:https://openlibrary.org}") String ol,
                              @Value("${lifeos.resources.europepmc-url:https://www.ebi.ac.uk/europepmc/webservices/rest}") String epmc,
                              @Value("${lifeos.resources.arxiv-url:https://export.arxiv.org}") String arxiv,
                              @Value("${lifeos.resources.openalex-url:https://api.openalex.org}") String oa,
                              @Value("${lifeos.resources.openalex-key:}") String oaKey,
                              @Value("${lifeos.resources.allow-local-sources:false}") boolean allowLocal) {
        this.jdbc = jdbc; this.gateway = gateway; this.workspaces = workspaces; this.om = om;
        this.cfg = new ResourceSources.Cfg(strip(crossref), strip(ol), strip(epmc), strip(arxiv), strip(oa), oaKey, allowLocal);
    }
    private static String strip(String s) { return s.replaceAll("/+$", ""); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }

    @GetMapping("/me/resources/sources")
    public Map<String, Object> sources(@AuthenticationPrincipal Jwt j) {
        boolean minor = ExperienceController.safeMode(jdbc, uid(j)); var list = new ArrayList<Map<String, Object>>();
        for (var s : ResourceSources.REGISTRY) {
            String status = s.id().equals("youtube") ? "not_built" : s.needsKey() && cfg.openalexKey().isBlank() ? "needs_key" : minor && !s.id().equals("curated") ? "hidden_for_children" : "ready";
            list.add(Map.of("id", s.id(), "name", s.name(), "kind", s.kind(), "needs_key", s.needsKey(), "status", status, "note", s.note()));
        }
        return Map.of("sources", list, "note", "Search results come from these sources' own public interfaces. We keep links and short descriptions, not copies of their content.");
    }

    // ---------- search ----------
    @PostMapping("/me/resources/search")
    public Map<String, Object> search(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); boolean minor = ExperienceController.safeMode(jdbc, u); if (!app.lifeos.family.Guardian.of(jdbc, u).resourceSearchAllowed()) throw app.lifeos.family.Guardian.blocked("resource search");
        String query = b.get("query") == null ? "" : b.get("query").toString().trim(); if (query.length() < 2 || query.length() > 200) throw bad("Search needs 2 to 200 characters");
        List<String> q = ResourceSources.tokens(query); if (q.isEmpty()) throw bad("Use at least one word of 3 or more letters");
        String lang = str(b.get("language"), 10), level = str(b.get("level"), 20);
        if (level != null && !Set.of("beginner", "intermediate", "advanced").contains(level)) throw bad("level must be beginner, intermediate or advanced");
        boolean freeOnly = Boolean.TRUE.equals(b.get("free_only")) || b.get("free_only") == null;
        Set<String> types = new HashSet<>(); if (b.get("types") instanceof List<?> l) for (Object o : l) { if (!TYPES.contains(String.valueOf(o))) throw bad("Unknown type " + o); types.add(o.toString()); }
        int max = 8; if (b.get("max_per_source") != null) { try { max = Integer.parseInt(b.get("max_per_source").toString()); } catch (NumberFormatException e) { throw bad("max_per_source must be a number"); } } max = Math.max(1, Math.min(15, max));
        var statuses = new ArrayList<Map<String, Object>>(); var all = new ArrayList<Res>();
        all.addAll(ResourceSources.curated(q)); statuses.add(Map.of("source", "curated", "status", "ok", "count", all.size()));
        if (minor) { statuses.add(Map.of("source", "all_other", "status", "skipped", "message", "Children see the curated list only.")); }
        else {
            final int m = max; var futures = new LinkedHashMap<String, CompletableFuture<List<Res>>>();
            futures.put("openlibrary", cached("openlibrary", query, m, () -> ResourceSources.openlibrary(cfg, om, query, m)));
            futures.put("europepmc", cached("europepmc", query, m, () -> ResourceSources.europepmc(cfg, om, query, m)));
            futures.put("crossref", cached("crossref", query, m, () -> ResourceSources.crossref(cfg, om, query, m)));
            futures.put("arxiv", cached("arxiv", query, m, () -> ResourceSources.arxiv(cfg, query, m)));
            if (!cfg.openalexKey().isBlank()) futures.put("openalex", cached("openalex", query, m, () -> ResourceSources.openalex(cfg, om, query, m)));
            else statuses.add(Map.of("source", "openalex", "status", "skipped", "message", "No OpenAlex key set."));
            for (var e : futures.entrySet()) {
                try { var r = e.getValue().get(12, TimeUnit.SECONDS); all.addAll(r); statuses.add(Map.of("source", e.getKey(), "status", "ok", "count", r.size())); }
                catch (Exception ex) { Throwable c = ex.getCause() != null ? ex.getCause() : ex; statuses.add(Map.of("source", e.getKey(), "status", "unavailable", "message", "This source did not answer (" + (c.getMessage() == null ? c.getClass().getSimpleName() : c.getMessage()) + "). Other sources are still shown.")); }
            }
        }
        var res = ResourceSources.dedupe(all); int year = LocalDate.now().getYear(); var scored = new ArrayList<Map<String, Object>>();
        for (Res r : res) {
            if (!types.isEmpty() && !types.contains(r.type())) continue; if (freeOnly && ResourceSources.accessScore(r.access()) < 0.6) continue;
            var rk = ResourceSources.rank(r, q, lang, level, year); var m2 = new LinkedHashMap<String, Object>(); m2.put("title", r.title()); m2.put("creator", r.creator()); m2.put("source", r.source()); m2.put("resource_type", r.type()); m2.put("url", r.url());
            m2.put("description", r.description()); m2.put("language", r.language()); m2.put("published", r.published()); m2.put("access", r.access()); m2.put("access_label", GROUPS.get(r.access())); m2.put("license", r.license()); m2.put("difficulty", r.difficulty()); m2.put("curated", r.curated());
            m2.put("score", rk.get("score")); m2.put("why", rk.get("why")); m2.put("verification", "unverified"); scored.add(m2);
        }
        scored.sort((a, c) -> Double.compare((double) c.get("score"), (double) a.get("score")));
        var recommended = new ArrayList<>(scored.subList(0, Math.min(5, scored.size()))); var groups = new LinkedHashMap<String, List<Map<String, Object>>>();
        for (var e : GROUPS.entrySet()) { var g = scored.stream().filter(x -> x.get("access").equals(e.getKey())).toList(); if (!g.isEmpty()) groups.put(e.getValue(), g); }
        var out = new LinkedHashMap<String, Object>(); out.put("query", query); out.put("recommended", recommended); out.put("groups", groups); out.put("total", scored.size()); out.put("sources", statuses);
        out.put("hidden_paid_or_unknown", freeOnly ? res.size() - scored.size() : 0);
        out.put("note", "Ranking is by how well the words match, whether it is free, how well known the source is, language, age and level. It is not a quality review. Links were not opened from this server, so check a link before relying on it.");
        return out;
    }
    private interface Fetch { List<Res> go() throws Exception; }
    private CompletableFuture<List<Res>> cached(String source, String query, int max, Fetch f) {
        String key = source + "|" + max + "|" + query.toLowerCase().replaceAll("\\s+", " ");
        var hit = jdbc.sql("select payload::text p from resource_search_cache where cache_key = ? and fetched_at > now() - interval '6 hours'").param(key).query().listOfRows();
        if (!hit.isEmpty()) { try { return CompletableFuture.completedFuture(om.readValue(hit.get(0).get("p").toString(), new TypeReference<List<Res>>() {})); } catch (Exception ignored) { /* refetch */ } }
        return CompletableFuture.supplyAsync(() -> { try { var r = f.go(); try { jdbc.sql("insert into resource_search_cache(cache_key, payload) values (?, ?::jsonb) on conflict (cache_key) do update set payload = excluded.payload, fetched_at = now()").param(key).param(om.writeValueAsString(r)).update(); } catch (Exception ignored) { /* cache is optional */ } return r; } catch (Exception e) { throw new RuntimeException(e.getMessage(), e); } }).orTimeout(11, TimeUnit.SECONDS);
    }
    private static String str(Object o, int max) { if (o == null) return null; String s = o.toString().trim(); if (s.isEmpty()) return null; if (s.length() > max) throw bad("Value too long"); return s; }

    // ---------- library ----------
    private static final String COLS = "id, title, creator, source, resource_type, url, description, language, published, access, license, difficulty, duration_min, list_kind, status, rating, notes, tags, favourite, node_id, review_on, verification, verified_at, verify_note, created_at";
    private static void checkUrl(String url) {
        URI u; try { u = URI.create(url); } catch (Exception e) { throw bad("That is not a valid link"); }
        String s = u.getScheme() == null ? "" : u.getScheme().toLowerCase(); if (!(s.equals("https") || s.equals("http")) || u.getHost() == null || u.getUserInfo() != null || url.length() > 1000) throw bad("Links must start with http:// or https:// and have no password in them");
    }
    @PostMapping("/me/library") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> save(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); String title = str(b.get("title"), 300), url = str(b.get("url"), 1000); if (title == null || url == null) throw bad("title and url are required"); checkUrl(url);
        String type = b.get("resource_type") == null ? "article" : b.get("resource_type").toString(); if (!TYPES.contains(type)) throw bad("Unknown resource_type");
        String access = b.get("access") == null ? "unknown" : b.get("access").toString(); if (!ACCESS.contains(access)) throw bad("Unknown access");
        String list = b.get("list_kind") == null ? ("video".equals(type) ? "watch" : "course".equals(type) ? "course" : "reading") : b.get("list_kind").toString(); if (!LISTS.contains(list)) throw bad("Unknown list_kind");
        String diff = str(b.get("difficulty"), 20); if (diff != null && !Set.of("beginner", "intermediate", "advanced").contains(diff)) throw bad("Unknown difficulty");
        if (jdbc.sql("select count(*) from library_items where user_id = ?").param(u).query(Long.class).single() >= 2000) throw bad("Library is full (2000 items)");
        UUID node = b.get("node_id") == null ? null : UUID.fromString(b.get("node_id").toString()); if (node != null) ownedNode(u, node);
        var ex = jdbc.sql("select id from library_items where user_id = ? and url = ?").param(u).param(url).query().listOfRows(); if (!ex.isEmpty()) throw new ApiException(HttpStatus.CONFLICT, "Already in your library");
        String source = b.get("source") == null ? "manual" : str(b.get("source"), 30);
        UUID id = jdbc.sql("insert into library_items(user_id, title, creator, source, resource_type, url, description, language, published, access, license, difficulty, list_kind, node_id) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?) returning id")
            .param(u).param(title).param(str(b.get("creator"), 200)).param(source).param(type).param(url).param(str(b.get("description"), 1000)).param(str(b.get("language"), 20)).param(str(b.get("published"), 20)).param(access).param(str(b.get("license"), 200)).param(diff).param(list).param(node).query(UUID.class).single();
        return item(u, id);
    }
    private void ownedNode(UUID u, UUID node) { if (jdbc.sql("select 1 from curriculum_nodes n join curricula c on c.id = n.curriculum_id where n.id = ? and (c.owner_id is null or c.owner_id = ?)").param(node).param(u).query().listOfRows().isEmpty()) throw nf(); }
    private static Map<String, Object> fix(Map<String, Object> row) {
        var m = new LinkedHashMap<>(row);
        if (m.get("tags") instanceof java.sql.Array a) { try { m.put("tags", Arrays.asList((Object[]) a.getArray())); } catch (java.sql.SQLException e) { m.put("tags", List.of()); } }
        return m;
    }
    private Map<String, Object> item(UUID u, UUID id) { var r = jdbc.sql("select " + COLS + " from library_items where id = ? and user_id = ?").param(id).param(u).query().listOfRows(); if (r.isEmpty()) throw nf(); return fix(r.get(0)); }
    @GetMapping("/me/library")
    public Map<String, Object> list(@AuthenticationPrincipal Jwt j, @RequestParam(required = false) String list, @RequestParam(required = false) String status, @RequestParam(required = false) String q, @RequestParam(required = false) UUID node, @RequestParam(required = false) String tag) {
        UUID u = uid(j); var sql = new StringBuilder("select " + COLS + " from library_items where user_id = :u"); var p = new HashMap<String, Object>(); p.put("u", u);
        if (list != null) { if (!LISTS.contains(list)) throw bad("Unknown list"); sql.append(" and list_kind = :l"); p.put("l", list); }
        if (status != null) { if (!STATUS.contains(status)) throw bad("Unknown status"); sql.append(" and status = :s"); p.put("s", status); }
        if (node != null) { sql.append(" and node_id = :n"); p.put("n", node); }
        if (tag != null) { sql.append(" and :t = any(tags)"); p.put("t", tag.toLowerCase()); }
        if (q != null && !q.isBlank()) { sql.append(" and (title ilike :q or coalesce(notes,'') ilike :q or coalesce(creator,'') ilike :q)"); p.put("q", "%" + q.trim().replace("%", "") + "%"); }
        sql.append(" order by favourite desc, updated_at desc limit 500"); var s = jdbc.sql(sql.toString()); for (var e : p.entrySet()) s = s.param(e.getKey(), e.getValue());
        var rows = s.query().listOfRows().stream().map(DiscoveryController::fix).toList(); long done = rows.stream().filter(r -> "done".equals(r.get("status"))).count();
        return Map.of("items", rows, "count", rows.size(), "done", done);
    }
    @PatchMapping("/me/library/{id}")
    public Map<String, Object> update(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); item(u, id);
        if (b.containsKey("status")) { String s = String.valueOf(b.get("status")); if (!STATUS.contains(s)) throw bad("Unknown status"); jdbc.sql("update library_items set status = ? where id = ?").param(s).param(id).update(); }
        if (b.containsKey("list_kind")) { String s = String.valueOf(b.get("list_kind")); if (!LISTS.contains(s)) throw bad("Unknown list_kind"); jdbc.sql("update library_items set list_kind = ? where id = ?").param(s).param(id).update(); }
        if (b.containsKey("rating")) { Integer r = null; if (b.get("rating") != null) { try { r = Integer.parseInt(b.get("rating").toString()); } catch (NumberFormatException e) { throw bad("rating must be 1 to 5"); } if (r < 1 || r > 5) throw bad("rating must be 1 to 5"); } jdbc.sql("update library_items set rating = ? where id = ?").param(r).param(id).update(); }
        if (b.containsKey("notes")) { String n = b.get("notes") == null ? null : b.get("notes").toString(); if (n != null && n.length() > 4000) throw bad("Notes can be up to 4000 characters"); jdbc.sql("update library_items set notes = ? where id = ?").param(n).param(id).update(); }
        if (b.containsKey("favourite")) jdbc.sql("update library_items set favourite = ? where id = ?").param(Boolean.TRUE.equals(b.get("favourite"))).param(id).update();
        if (b.containsKey("tags")) { var t = new LinkedHashSet<String>(); if (b.get("tags") instanceof List<?> l) for (Object o : l) { String s = o.toString().trim().toLowerCase(); if (!s.isEmpty()) { if (s.length() > 30) throw bad("Tags are up to 30 characters"); t.add(s); } } if (t.size() > 12) throw bad("Up to 12 tags"); jdbc.sql("update library_items set tags = ?::text[] where id = ?").param("{" + String.join(",", t.stream().map(x -> "\"" + x.replace("\"", "") + "\"").toList()) + "}").param(id).update(); }
        if (b.containsKey("node_id")) { UUID n = b.get("node_id") == null ? null : UUID.fromString(b.get("node_id").toString()); if (n != null) ownedNode(u, n); jdbc.sql("update library_items set node_id = ? where id = ?").param(n).param(id).update(); }
        if (b.containsKey("review_on")) { Date d = null; if (b.get("review_on") != null) { try { d = Date.valueOf(LocalDate.parse(b.get("review_on").toString())); } catch (Exception e) { throw bad("review_on must be a date"); } } jdbc.sql("update library_items set review_on = ? where id = ?").param(d).param(id).update(); }
        jdbc.sql("update library_items set updated_at = now() where id = ?").param(id).update(); return item(u, id);
    }
    @DeleteMapping("/me/library/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { if (jdbc.sql("delete from library_items where id = ? and user_id = ?").param(id).param(uid(j)).update() == 0) throw nf(); }

    // ---------- link check ----------
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NORMAL).build();
    private Map<String, Object> checkOne(UUID u, Map<String, Object> it) {
        String url = it.get("url").toString(), state, note;
        try {
            var target = app.lifeos.ai.UrlGuard.check(url, cfg.allowLocal(), cfg.allowLocal());
            var r = HTTP.send(HttpRequest.newBuilder(target).timeout(Duration.ofSeconds(6)).header("User-Agent", "Livoriyo/0.1 link check").method("HEAD", HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.discarding()); int c = r.statusCode();
            if (c == 405 || c == 403) { r = HTTP.send(HttpRequest.newBuilder(target).timeout(Duration.ofSeconds(6)).header("User-Agent", "Livoriyo/0.1 link check").GET().build(), HttpResponse.BodyHandlers.discarding()); c = r.statusCode(); }
            if (c / 100 == 2) { state = "ok"; note = "Opened normally (" + c + ")"; } else if (c == 404 || c == 410) { state = "flagged"; note = "The page is gone (" + c + ")"; } else { state = "unverified"; note = "Could not confirm: the site answered " + c + ". It may block automated checks."; }
        } catch (ApiException e) { state = "unverified"; note = "Could not check: " + e.getMessage(); }
        catch (Exception e) { state = "unverified"; note = "Could not check from this server (" + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()) + ")"; }
        jdbc.sql("update library_items set verification = ?, verified_at = now(), verify_note = ? where id = ? and user_id = ?").param(state).param(note).param(it.get("id")).param(u).update();
        return Map.of("id", it.get("id"), "verification", state, "note", note);
    }
    @PostMapping("/me/library/{id}/check")
    public Map<String, Object> check(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { UUID u = uid(j); return checkOne(u, item(u, id)); }
    @PostMapping("/me/library/check-all")
    public Map<String, Object> checkAll(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); var rows = jdbc.sql("select id, url from library_items where user_id = ? order by verified_at nulls first limit 15").param(u).query().listOfRows(); var res = new ArrayList<Map<String, Object>>(); for (var r : rows) res.add(checkOne(u, r));
        return Map.of("checked", res.size(), "results", res, "note", "Checks up to 15 links at a time. A failed check is flagged, never deleted.");
    }

    // ---------- AI over metadata ----------
    static final Map<String, String> ACTIONS = Map.of(
        "plan", "Write a short learning plan that uses these resources, in a sensible order, with a rough time per step.",
        "prerequisites", "List what a learner should know before starting each resource, based on its title and description.",
        "compare", "Compare these resources: who each is best for, level, and trade-offs. Be fair; do not pick a winner without saying why.",
        "questions", "Write 5 revision questions a learner could answer after working through these resources, based on the topics the titles suggest.",
        "why", "Explain in plain words why each resource might suit a learner, and one caution for each.");
    @PostMapping("/workspaces/{ws}/library/ai")
    public Map<String, Object> ai(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); String action = String.valueOf(b.get("action"));
        if (!(b.get("item_ids") instanceof List<?> ids) || ids.isEmpty() || ids.size() > 10) throw bad("Choose 1 to 10 items");
        var items = new ArrayList<Map<String, Object>>(); for (Object o : ids) { UUID id; try { id = UUID.fromString(o.toString()); } catch (Exception e) { throw bad("Bad item id"); } items.add(item(u, id)); }
        var res = new LinkedHashMap<String, Object>(); res.put("basis", "Titles, creators and short descriptions only. I have not read or watched any of this content.");
        if (action.equals("checklist") || action.equals("order")) {
            var sorted = new ArrayList<>(items); sorted.sort(Comparator.comparingInt((Map<String, Object> m) -> List.of("beginner", "intermediate", "advanced").indexOf(m.get("difficulty") == null ? "intermediate" : m.get("difficulty").toString())).thenComparingInt(m -> m.get("duration_min") == null ? 999 : (int) m.get("duration_min")).thenComparing(m -> m.get("title").toString()));
            var lines = new ArrayList<String>(); int n = 1; for (var m : sorted) lines.add((action.equals("order") ? n++ + ". " : "- [ ] ") + m.get("title") + (m.get("difficulty") != null ? " (" + m.get("difficulty") + ")" : ""));
            res.put("ok", true); res.put("text", String.join("\n", lines)); res.put("ai", false); res.put("note", action.equals("order") ? "Ordered by stated level, then length, then title. This is a simple rule, not a judgement of the content." : "A plain checklist."); return res;
        }
        String task = ACTIONS.get(action); if (task == null) throw bad("action must be one of plan, prerequisites, compare, questions, why, checklist, order");
        boolean minor = ExperienceController.safeMode(jdbc, u); var sb = new StringBuilder();
        for (var m : items) sb.append("- ").append(m.get("title")).append(m.get("creator") != null ? " by " + m.get("creator") : "").append(" [").append(m.get("resource_type")).append(", ").append(m.get("access")).append("]").append(m.get("description") != null ? ": " + m.get("description") : "").append('\n');
        String sys = "You help a learner use resources they saved. You only know the titles, creators and short descriptions listed. You have NOT read, watched or opened any of them, so never describe their contents, chapters, quotes or claims as if you had; say what you can reasonably infer and mark it as a guess. Never invent resources, links or page numbers. " + (minor ? "The learner is a child; use simple, age-appropriate words. " : "") + task;
        try { var r = gateway.complete(u, ws, "library", action, List.of(new LlmClient.Msg("system", sys), new LlmClient.Msg("user", sb.toString())), 900, 0.3, false); res.put("ok", true); res.put("text", r.text()); res.put("ai", true); res.put("provider", r.provider()); res.put("model", r.model()); res.put("paid", r.paid()); res.put("note", "Written by an AI from titles and descriptions only. Check it against the sources."); return res; }
        catch (ApiException e) { if (e.status() != HttpStatus.SERVICE_UNAVAILABLE && e.status() != HttpStatus.CONFLICT) throw e; res.put("ok", false); res.put("error", e.getMessage()); res.put("note", "The checklist and reading order still work without AI."); return res; }
    }
}
