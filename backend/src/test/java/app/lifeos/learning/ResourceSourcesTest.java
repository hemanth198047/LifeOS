package app.lifeos.learning;

import static org.junit.jupiter.api.Assertions.*;

import app.lifeos.learning.ResourceSources.Res;
import java.util.List;
import org.junit.jupiter.api.Test;

class ResourceSourcesTest {
    static Res r(String title, String src, String url, String access, String pub, String desc) { return new Res(title, null, src, "paper", url, desc, "en", pub, access, null, null, null, "curated".equals(src), List.of()); }

    @Test void tokensDropShortAndStopWords() { assertEquals(List.of("fractions", "grade"), ResourceSources.tokens("How to add fractions in grade 6!").stream().filter(x -> x.equals("fractions") || x.equals("grade")).toList()); assertFalse(ResourceSources.tokens("the and for").size() > 0); }
    @Test void dedupeByDoiPrefersBetterAccess() {
        var a = r("Deep learning", "crossref", "https://doi.org/10.1/abc", "unknown", "2015", null); var b = r("Deep learning", "europepmc", "https://DOI.org/10.1/ABC", "free_read", "2015", null);
        var out = ResourceSources.dedupe(List.of(a, b)); assertEquals(1, out.size()); assertEquals("free_read", out.get(0).access());
    }
    @Test void dedupeByTitleAndYear() { var out = ResourceSources.dedupe(List.of(r("Attention is all you need", "arxiv", "https://arxiv.org/abs/1706", "free_read", "2017", null), r("Attention Is All You Need", "crossref", "https://doi.org/10.5/x", "unknown", "2017", null))); assertEquals(1, out.size()); assertEquals("arxiv", out.get(0).source()); }
    @Test void differentYearsStaySeparate() { assertEquals(2, ResourceSources.dedupe(List.of(r("Introduction to algebra", "a", "https://x.org/1", "free", "2001", null), r("Introduction to algebra", "b", "https://y.org/2", "free", "2019", null))).size()); }
    @Test void freeOutranksUnknownWhenRelevanceEqual() {
        var q = ResourceSources.tokens("photosynthesis"); var free = ResourceSources.rank(r("Photosynthesis basics", "arxiv", "https://a/1", "free_read", "2020", null), q, null, null, 2026); var unk = ResourceSources.rank(r("Photosynthesis basics", "arxiv", "https://a/2", "unknown", "2020", null), q, null, null, 2026);
        assertTrue((double) free.get("score") > (double) unk.get("score"));
    }
    @Test void relevanceDominates() {
        var q = ResourceSources.tokens("quadratic equations"); var on = ResourceSources.rank(r("Solving quadratic equations", "crossref", "https://a/1", "unknown", "2010", null), q, null, null, 2026); var off = ResourceSources.rank(r("Cooking pasta", "curated", "https://a/2", "free", "2024", null), q, null, null, 2026);
        assertTrue((double) on.get("score") > (double) off.get("score"));
    }
    @Test void rankExplainsItself() { var m = ResourceSources.rank(r("Algebra", "curated", "https://a/1", "open", "2024", null), ResourceSources.tokens("algebra"), null, null, 2026); assertTrue(m.get("why").toString().contains("curated")); }
    @Test void curatedMatchesTopicAndNothingInventedForUnknown() {
        assertTrue(ResourceSources.curated(List.of("algebra")).stream().anyMatch(x -> x.title().contains("Khan")));
        assertTrue(ResourceSources.curated(List.of("zzzqqq")).isEmpty());
        for (var c : ResourceSources.CATALOGUE) assertTrue(c.url().startsWith("https://"), c.url());
    }
    @Test void normUrlIgnoresSchemeWwwAndFragment() { assertEquals(ResourceSources.normUrl("http://www.Example.com/a/#x"), ResourceSources.normUrl("https://example.com/a")); }
}
