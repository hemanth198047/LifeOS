package app.lifeos.learning;

import app.lifeos.ai.UrlGuard;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

/**
 * ALIVE A9: source registry and adapters. Official APIs only. We keep links and metadata, never page copies.
 * Pure helpers (normalise, dedupe, rank) have no I/O so they are unit-tested; adapters do I/O with a short timeout and never throw to callers.
 */
public final class ResourceSources {
    private ResourceSources() {}

    public record Res(String title, String creator, String source, String type, String url, String description, String language, String published,
                      String access, String license, String difficulty, Integer durationMin, boolean curated, List<String> topics) {}
    public record Source(String id, String name, String kind, boolean needsKey, String note) {}

    public static final List<Source> REGISTRY = List.of(
        new Source("curated", "Curated free catalogue", "catalogue", false, "Hand-picked well-known free sites. Links point to the site's front page or a section, not a specific page, and have not been link-checked from the server."),
        new Source("openlibrary", "Open Library", "books", false, "Books. Only titles marked as freely readable count as free."),
        new Source("europepmc", "Europe PMC", "papers", false, "Biomedical and life-science papers. Open access flag taken from the source."),
        new Source("crossref", "Crossref", "papers", false, "Scholarly metadata. Access is usually unknown because Crossref does not say whether a paper is free."),
        new Source("arxiv", "arXiv", "papers", false, "Preprints, free to read. Not peer reviewed."),
        new Source("openalex", "OpenAlex", "papers", true, "Needs a free API key (LIFEOS_OPENALEX_KEY)."),
        new Source("youtube", "YouTube Data API", "video", true, "Not built yet. Needs a key and has a small daily quota."));

    static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]{3,}");
    static final Set<String> STOP = Set.of("the", "and", "for", "with", "how", "what", "why", "about", "from", "into", "that", "this", "are", "you", "our");

    public static List<String> tokens(String q) {
        var out = new LinkedHashSet<String>(); var m = WORD.matcher(q == null ? "" : q.toLowerCase());
        while (m.find()) { if (!STOP.contains(m.group())) out.add(m.group()); }
        return new ArrayList<>(out);
    }
    public static String normUrl(String u) {
        if (u == null) return "";
        String s = u.trim().toLowerCase().replaceFirst("^https?://(www\\.)?", "").replaceAll("[#?].*$", "").replaceAll("/+$", "");
        return s;
    }
    static String key(Res r) {
        String doi = r.url() != null && r.url().toLowerCase().contains("doi.org/") ? r.url().toLowerCase().replaceFirst(".*doi\\.org/", "") : null;
        if (doi != null) return "doi:" + doi;
        return "u:" + normUrl(r.url());
    }
    static String titleKey(Res r) { return (r.title() == null ? "" : r.title().toLowerCase().replaceAll("[^\\p{L}\\p{N}]+", " ").trim()) + "|" + (r.published() == null ? "" : r.published().length() >= 4 ? r.published().substring(0, 4) : ""); }

    /** Removes duplicates by DOI/URL and by title+year. The better access wins, then the better-known source. */
    public static List<Res> dedupe(List<Res> in) {
        var byKey = new LinkedHashMap<String, Res>();
        for (Res r : in) {
            String k = key(r), t = "t:" + titleKey(r);
            String hit = byKey.containsKey(k) ? k : (r.title() != null && r.title().length() > 8 && byKey.containsKey(t) ? t : null);
            if (hit == null) { byKey.put(k, r); byKey.put(t, r); continue; }
            Res old = byKey.get(hit);
            if (accessScore(r.access()) > accessScore(old.access()) || (accessScore(r.access()) == accessScore(old.access()) && authority(r.source()) > authority(old.source()))) { byKey.put(k, r); byKey.put(t, r); }
        }
        return new ArrayList<>(new LinkedHashSet<>(byKey.values()));
    }
    public static double accessScore(String a) {
        return switch (a == null ? "unknown" : a) { case "free" -> 1.0; case "open" -> 1.0; case "free_read" -> 0.9; case "free_registration" -> 0.6; case "preview" -> 0.4; case "unknown" -> 0.3; default -> 0.0; };
    }
    public static double authority(String s) {
        return switch (s == null ? "" : s) { case "curated" -> 1.0; case "europepmc", "openalex" -> 0.8; case "crossref" -> 0.75; case "openlibrary" -> 0.7; case "arxiv" -> 0.6; default -> 0.4; };
    }

    /** Transparent rank: relevance 50%, access 20%, authority 15%, language 5%, recency 5%, level fit 5%. Returns score and reasons. */
    public static Map<String, Object> rank(Res r, List<String> q, String lang, String level, int thisYear) {
        String title = (r.title() == null ? "" : r.title()).toLowerCase(), body = ((r.description() == null ? "" : r.description()) + " " + String.join(" ", r.topics())).toLowerCase();
        double rel = 0; if (!q.isEmpty()) { double h = 0; for (String t : q) { if (title.contains(t)) h += 1; else if (body.contains(t)) h += 0.5; } rel = h / q.size(); }
        double acc = accessScore(r.access()), au = authority(r.source());
        double lg = lang == null || lang.isBlank() || r.language() == null || r.language().isBlank() ? 0.5 : (r.language().toLowerCase().startsWith(lang.toLowerCase()) ? 1 : 0);
        double rec = 0.5; try { if (r.published() != null && r.published().length() >= 4) { int age = thisYear - Integer.parseInt(r.published().substring(0, 4)); rec = age <= 3 ? 1 : age <= 10 ? 0.7 : age <= 25 ? 0.5 : 0.3; } } catch (NumberFormatException ignored) {}
        double lv = level == null || level.isBlank() || r.difficulty() == null ? 0.5 : (level.equals(r.difficulty()) ? 1 : 0);
        double score = 0.5 * rel + 0.2 * acc + 0.15 * au + 0.05 * lg + 0.05 * rec + 0.05 * lv;
        var why = new ArrayList<String>();
        if (rel >= 0.99) why.add("every search word appears in the title or description"); else if (rel > 0) why.add("some search words match");
        if (acc >= 0.9) why.add("free to read or openly licensed"); else if (acc <= 0.3) why.add("access not confirmed");
        if (r.curated()) why.add("from the curated catalogue");
        if (lv == 1 && r.difficulty() != null) why.add("matches your level");
        return Map.of("score", Math.round(score * 1000) / 1000.0, "why", String.join("; ", why));
    }

    // ---------------- adapters ----------------
    public record Cfg(String crossref, String openlibrary, String europepmc, String arxiv, String openalex, String openalexKey, boolean allowLocal) {}
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NORMAL).build();
    private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }
    private static String get(String url, boolean allowLocal) throws Exception {
        URI u = UrlGuard.check(url, allowLocal, allowLocal);
        var res = HTTP.send(HttpRequest.newBuilder(u).timeout(Duration.ofSeconds(8)).header("User-Agent", "Livoriyo/0.1 (self-hosted learning app)").GET().build(), HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() == 429) throw new IllegalStateException("rate limited by the source");
        if (res.statusCode() / 100 != 2) throw new IllegalStateException("source answered " + res.statusCode());
        String b = res.body(); return b.length() > 2_000_000 ? b.substring(0, 2_000_000) : b;
    }
    private static String text(JsonNode n, String f) { JsonNode v = n.get(f); return v == null || v.isNull() ? null : v.asText(null); }
    private static String strip(String s) { return s == null ? null : s.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim(); }
    private static String cut(String s, int n) { return s == null ? null : s.length() > n ? s.substring(0, n - 1) + "…" : s; }

    public static List<Res> crossref(Cfg c, ObjectMapper om, String q, int max) throws Exception {
        JsonNode root = om.readTree(get(c.crossref() + "/works?rows=" + max + "&select=DOI,title,author,issued,URL,abstract,license,type,language&query=" + enc(q), c.allowLocal()));
        var out = new ArrayList<Res>();
        for (JsonNode it : root.path("message").path("items")) {
            String title = it.path("title").path(0).asText(null); String doi = text(it, "DOI"); if (title == null || doi == null) continue;
            String creator = null; if (it.path("author").size() > 0) { var a = it.path("author").get(0); creator = ((text(a, "given") == null ? "" : text(a, "given") + " ") + (text(a, "family") == null ? "" : text(a, "family"))).trim() + (it.path("author").size() > 1 ? " et al." : ""); }
            String lic = null; boolean open = false; for (JsonNode l : it.path("license")) { String lu = text(l, "URL"); if (lu != null && lu.contains("creativecommons.org")) { lic = lu; open = true; break; } }
            out.add(new Res(cut(title, 300), creator, "crossref", "paper", "https://doi.org/" + doi, cut(strip(text(it, "abstract")), 500), text(it, "language"), it.path("issued").path("date-parts").path(0).path(0).asText(null), open ? "open" : "unknown", lic, null, null, false, List.of()));
        }
        return out;
    }
    public static List<Res> openlibrary(Cfg c, ObjectMapper om, String q, int max) throws Exception {
        JsonNode root = om.readTree(get(c.openlibrary() + "/search.json?limit=" + max + "&fields=key,title,author_name,first_publish_year,language,ebook_access&q=" + enc(q), c.allowLocal()));
        var out = new ArrayList<Res>();
        for (JsonNode d : root.path("docs")) {
            String key = text(d, "key"), title = text(d, "title"); if (key == null || title == null || !key.startsWith("/")) continue;
            String ea = text(d, "ebook_access"); String access = "public".equals(ea) ? "free_read" : "borrowable".equals(ea) ? "free_registration" : "unknown";
            out.add(new Res(cut(title, 300), d.path("author_name").path(0).asText(null), "openlibrary", "book", "https://openlibrary.org" + key, null, d.path("language").path(0).asText(null), text(d, "first_publish_year"), access, null, null, null, false, List.of()));
        }
        return out;
    }
    public static List<Res> europepmc(Cfg c, ObjectMapper om, String q, int max) throws Exception {
        JsonNode root = om.readTree(get(c.europepmc() + "/search?format=json&resultType=lite&pageSize=" + max + "&query=" + enc(q), c.allowLocal()));
        var out = new ArrayList<Res>();
        for (JsonNode r : root.path("resultList").path("result")) {
            String id = text(r, "id"), src = text(r, "source"), title = text(r, "title"); if (id == null || src == null || title == null) continue;
            out.add(new Res(cut(strip(title), 300), text(r, "authorString"), "europepmc", "paper", "https://europepmc.org/article/" + src + "/" + id, null, null, text(r, "pubYear"), "Y".equals(text(r, "isOpenAccess")) ? "free_read" : "unknown", null, null, null, false, List.of()));
        }
        return out;
    }
    public static List<Res> arxiv(Cfg c, String q, int max) throws Exception {
        String xml = get(c.arxiv() + "/api/query?max_results=" + max + "&search_query=all:" + enc(q), c.allowLocal());
        var f = DocumentBuilderFactory.newInstance(); f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true); f.setExpandEntityReferences(false);
        var doc = f.newDocumentBuilder().parse(new java.io.ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8))); NodeList entries = doc.getElementsByTagName("entry"); var out = new ArrayList<Res>();
        for (int i = 0; i < entries.getLength(); i++) {
            Element e = (Element) entries.item(i); String id = tag(e, "id"), title = tag(e, "title"); if (id == null || title == null || !id.startsWith("http")) continue;
            NodeList au = e.getElementsByTagName("name"); String creator = au.getLength() == 0 ? null : au.item(0).getTextContent().trim() + (au.getLength() > 1 ? " et al." : ""); String pub = tag(e, "published");
            out.add(new Res(cut(title.replaceAll("\\s+", " "), 300), creator, "arxiv", "paper", id.replaceFirst("^http://", "https://"), cut(tag(e, "summary") == null ? null : tag(e, "summary").replaceAll("\\s+", " "), 500), "en", pub == null || pub.length() < 4 ? null : pub.substring(0, 4), "free_read", null, "advanced", null, false, List.of()));
        }
        return out;
    }
    private static String tag(Element e, String n) { NodeList l = e.getElementsByTagName(n); return l.getLength() == 0 ? null : l.item(0).getTextContent().trim(); }
    public static List<Res> openalex(Cfg c, ObjectMapper om, String q, int max) throws Exception {
        JsonNode root = om.readTree(get(c.openalex() + "/works?per-page=" + max + "&api_key=" + enc(c.openalexKey()) + "&search=" + enc(q), c.allowLocal()));
        var out = new ArrayList<Res>();
        for (JsonNode w : root.path("results")) {
            String title = text(w, "display_name"), doi = text(w, "doi"), land = w.path("primary_location").path("landing_page_url").asText(null); String url = doi != null ? doi : land; if (title == null || url == null) continue;
            out.add(new Res(cut(title, 300), w.path("authorships").path(0).path("author").path("display_name").asText(null), "openalex", "paper", url, null, text(w, "language"), text(w, "publication_year"), w.path("open_access").path("is_oa").asBoolean(false) ? "free_read" : "unknown", null, null, null, false, List.of()));
        }
        return out;
    }

    // ---------------- curated catalogue (front pages only; no deep links invented) ----------------
    private static Res cur(String title, String by, String url, String type, String desc, String lic, String diff, String... topics) { return new Res(title, by, "curated", type, url, desc, "en", null, lic != null && lic.startsWith("CC") || "Public domain".equals(lic) ? "open" : "free", lic, diff, null, true, List.of(topics)); }
    public static final List<Res> CATALOGUE = List.of(
        cur("OpenStax free textbooks", "OpenStax, Rice University", "https://openstax.org/subjects", "book", "Free college and high-school textbooks in maths, science, social sciences and more.", "CC BY (most titles)", "intermediate", "maths", "algebra", "calculus", "physics", "chemistry", "biology", "statistics", "economics", "textbook"),
        cur("MIT OpenCourseWare", "MIT", "https://ocw.mit.edu/", "course", "Course materials from MIT classes: lecture notes, problem sets, some videos.", "CC BY-NC-SA (most courses)", "advanced", "maths", "physics", "chemistry", "biology", "computer", "programming", "engineering", "economics", "course"),
        cur("Khan Academy", "Khan Academy", "https://www.khanacademy.org/", "course", "Free lessons, practice and videos from early years to early college.", null, "beginner", "maths", "fractions", "decimals", "arithmetic", "algebra", "geometry", "science", "physics", "chemistry", "biology", "grammar", "economics", "history"),
        cur("NCERT textbooks", "NCERT, India", "https://ncert.nic.in/textbook.php", "book", "Official Indian school textbooks, free to read online.", null, "beginner", "maths", "fractions", "arithmetic", "science", "physics", "chemistry", "biology", "history", "geography", "civics", "english", "textbook"),
        cur("CK-12 FlexBooks", "CK-12 Foundation", "https://www.ck12.org/", "book", "Free school-level books, practice and simulations.", "CC BY-NC (most content)", "beginner", "maths", "algebra", "geometry", "science", "physics", "chemistry", "biology"),
        cur("PhET Interactive Simulations", "University of Colorado Boulder", "https://phet.colorado.edu/", "interactive", "Free interactive science and maths simulations. Linked out, not embedded.", "CC BY (most simulations)", "beginner", "physics", "chemistry", "biology", "maths", "simulation", "electricity", "waves", "energy"),
        cur("GeoGebra", "GeoGebra", "https://www.geogebra.org/", "interactive", "Free graphing, geometry and algebra tools. Linked out, not embedded.", null, "beginner", "maths", "geometry", "algebra", "graph", "calculus"),
        cur("Project Gutenberg", "Project Gutenberg", "https://www.gutenberg.org/", "book", "Over 70,000 free books whose copyright has expired.", "Public domain (US)", "intermediate", "literature", "novel", "poetry", "classics", "history", "philosophy"),
        cur("Wikibooks", "Wikimedia Foundation", "https://en.wikibooks.org/", "book", "Open-content textbooks anyone can edit. Quality varies, so check against another source.", "CC BY-SA", "intermediate", "programming", "computer", "science", "maths", "languages"),
        cur("Wikipedia", "Wikimedia Foundation", "https://en.wikipedia.org/", "article", "A good starting point for names and overviews. Follow its references for anything important.", "CC BY-SA", "beginner", "history", "science", "geography", "biography", "overview"),
        cur("freeCodeCamp", "freeCodeCamp", "https://www.freecodecamp.org/", "course", "Free coding lessons and projects.", null, "beginner", "programming", "web", "javascript", "python", "computer", "coding"),
        cur("The Odin Project", "The Odin Project", "https://www.theodinproject.com/", "course", "Free open-source web development curriculum.", null, "beginner", "programming", "web", "javascript", "ruby", "coding"));
    public static List<Res> curated(List<String> q) {
        var out = new ArrayList<Res>();
        for (Res r : CATALOGUE) { for (String t : q) { boolean hit = r.topics().stream().anyMatch(x -> x.startsWith(t) || t.startsWith(x)) || r.title().toLowerCase().contains(t); if (hit) { out.add(r); break; } } }
        return out;
    }
}
