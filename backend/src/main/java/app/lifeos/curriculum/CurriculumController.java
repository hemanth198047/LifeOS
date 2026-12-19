package app.lifeos.curriculum;

import app.lifeos.common.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * ALIVE A4: syllabus (curricula + topic tree + prerequisites), topic-level mastery, practice and an adaptive, optional diagnostic.
 * Everything is per user. Built-in starters are read-only for everyone (copy one to edit). Answers never leave the server before the learner answers.
 */
@RestController
@RequestMapping("/api/v1/me")
public class CurriculumController {
    static final Set<String> KINDS = Set.of("unit", "chapter", "topic", "subtopic", "objective"), STATUSES = Set.of("not_started", "learning", "practicing", "revision", "confident", "completed");
    private final JdbcClient jdbc; private final ObjectMapper json;
    public CurriculumController(JdbcClient jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }
    private static String s(Object o, int max, String field) { if (o == null) return null; String v = o.toString().trim(); if (v.length() > max) throw new ApiException(HttpStatus.BAD_REQUEST, field + " is too long"); return v.isEmpty() ? null : v; }

    // ---------- access helpers ----------
    private Map<String, Object> curriculum(UUID user, UUID id, boolean write) {
        var r = jdbc.sql("select * from curricula where id = ? and (owner_id = ? or owner_id is null)").param(id).param(user).query().listOfRows(); if (r.isEmpty()) throw nf();
        if (write && r.get(0).get("owner_id") == null) throw new ApiException(HttpStatus.FORBIDDEN, "Built-in curricula are read-only. Copy it to make your own.");
        return r.get(0);
    }
    private UUID curriculumOfNode(UUID user, UUID node, boolean write) {
        UUID c = jdbc.sql("select curriculum_id from curriculum_nodes where id = ?").param(node).query(UUID.class).optional().orElseThrow(CurriculumController::nf); curriculum(user, c, write); return c;
    }

    // ---------- curricula ----------
    @GetMapping("/curricula") public List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j);
        return jdbc.sql("""
            select c.id, c.title, c.board, c.grade, c.subject, c.source, c.verified, c.owner_id is null builtin,
                   (select count(*) from curriculum_nodes n where n.curriculum_id = c.id and n.kind in ('topic','subtopic','objective')) topics,
                   (select count(*) from skill_mastery m join curriculum_nodes n on n.id = m.node_id where n.curriculum_id = c.id and m.user_id = ? and m.attempts > 0) assessed
            from curricula c where c.owner_id = ? or c.owner_id is null order by c.owner_id is null, c.title""").param(u).param(u).query().listOfRows();
    }

    @PostMapping("/curricula") @Transactional public Map<String, Object> create(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); String title = s(b.get("title"), 120, "title"); if (title == null) throw new ApiException(HttpStatus.BAD_REQUEST, "Give the curriculum a title");
        if (jdbc.sql("select count(*) from curricula where owner_id = ?").param(u).query(Long.class).single() >= 50) throw new ApiException(HttpStatus.BAD_REQUEST, "At most 50 curricula");
        var lines = Mastery.outline(b.get("outline") == null ? "" : b.get("outline").toString()); if (lines.size() > 500) throw new ApiException(HttpStatus.BAD_REQUEST, "Outline is limited to 500 lines");
        UUID id = jdbc.sql("insert into curricula(owner_id, title, board, grade, subject, source, verified) values (?,?,?,?,?,?,?) returning id").param(u).param(title).param(s(b.get("board"), 80, "board")).param(s(b.get("grade"), 40, "grade")).param(s(b.get("subject"), 80, "subject")).param(lines.isEmpty() ? "manual" : "import").param(lines.isEmpty()).query(UUID.class).single();
        UUID[] stack = new UUID[10]; int[] pos = new int[10];
        for (var l : lines) {
            int d = Math.min(l.depth(), 4); String kind = KINDS_BY_DEPTH[d]; UUID parent = d == 0 ? null : stack[d - 1];
            UUID n = jdbc.sql("insert into curriculum_nodes(curriculum_id, parent_id, kind, title, position) values (?,?,?,?,?) returning id").param(id).param(parent).param(kind).param(l.title()).param(pos[d]++).query(UUID.class).single();
            stack[d] = n; for (int k = d + 1; k < pos.length; k++) pos[k] = 0;
        }
        return detail(j, id);
    }
    private static final String[] KINDS_BY_DEPTH = { "unit", "chapter", "topic", "subtopic", "objective" };

    @PostMapping("/curricula/{id}/copy") @Transactional public Map<String, Object> copy(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = uid(j); var c = curriculum(u, id, false);
        if (jdbc.sql("select count(*) from curricula where owner_id = ?").param(u).query(Long.class).single() >= 50) throw new ApiException(HttpStatus.BAD_REQUEST, "At most 50 curricula");
        UUID nid = jdbc.sql("insert into curricula(owner_id, title, board, grade, subject, source, verified) values (?,?,?,?,?,'manual',false) returning id").param(u).param(c.get("title") + " (my copy)").param(c.get("board")).param(c.get("grade")).param(c.get("subject")).query(UUID.class).single();
        var nodes = jdbc.sql("select id, parent_id, kind, title, description, position, est_minutes, exam_relevance from curriculum_nodes where curriculum_id = ? order by position").param(id).query().listOfRows(); Map<Object, UUID> map = new HashMap<>();
        // parents are inserted before children because the unit rows have lower depth; loop until all inserted
        List<Map<String, Object>> todo = new ArrayList<>(nodes); int guard = 0;
        while (!todo.isEmpty() && guard++ < 20) { var it = todo.iterator(); while (it.hasNext()) { var n = it.next(); Object p = n.get("parent_id"); if (p != null && !map.containsKey(p)) continue;
            map.put(n.get("id"), jdbc.sql("insert into curriculum_nodes(curriculum_id, parent_id, kind, title, description, position, est_minutes, exam_relevance) values (?,?,?,?,?,?,?,?) returning id").param(nid).param(p == null ? null : map.get(p)).param(n.get("kind")).param(n.get("title")).param(n.get("description")).param(n.get("position")).param(n.get("est_minutes")).param(n.get("exam_relevance")).query(UUID.class).single()); it.remove(); } }
        for (var e : jdbc.sql("select e.prereq_id, e.node_id from curriculum_edges e join curriculum_nodes n on n.id = e.node_id where n.curriculum_id = ?").param(id).query().listOfRows()) jdbc.sql("insert into curriculum_edges values (?,?)").param(map.get(e.get("prereq_id"))).param(map.get(e.get("node_id"))).update();
        for (var q : jdbc.sql("select node_id, prompt, choices::text ch, answer, explanation, difficulty from questions where node_id in (select id from curriculum_nodes where curriculum_id = ?)").param(id).query().listOfRows())
            jdbc.sql("insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values (?,?,?,?::jsonb,?,?,?,false,'user')").param(map.get(q.get("node_id"))).param(u).param(q.get("prompt")).param(q.get("ch")).param(q.get("answer")).param(q.get("explanation")).param(q.get("difficulty")).update();
        return detail(j, nid);
    }

    @DeleteMapping("/curricula/{id}") public Map<String, Object> delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { curriculum(uid(j), id, true); jdbc.sql("delete from curricula where id = ?").param(id).update(); return Map.of("deleted", true); }

    @PutMapping("/curricula/{id}") public Map<String, Object> rename(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        curriculum(uid(j), id, true);
        if (b.get("title") != null) { String t = s(b.get("title"), 120, "title"); if (t == null) throw new ApiException(HttpStatus.BAD_REQUEST, "Title cannot be empty"); jdbc.sql("update curricula set title = ? where id = ?").param(t).param(id).update(); }
        if (b.containsKey("verified")) jdbc.sql("update curricula set verified = ? where id = ?").param(Boolean.TRUE.equals(b.get("verified"))).param(id).update();   // the owner confirms imported content
        return detail(j, id);
    }

    @GetMapping("/curricula/{id}") public Map<String, Object> detail(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = uid(j); var c = new LinkedHashMap<>(curriculum(u, id, false)); c.remove("owner_id"); Instant now = Instant.now();
        var nodes = jdbc.sql("""
            select n.id, n.parent_id, n.kind, n.title, n.description, n.position, n.est_minutes, n.exam_relevance,
                   coalesce(m.mastery,0) mastery, coalesce(m.attempts,0) attempts, coalesce(m.correct,0) correct, m.confidence, coalesce(m.status,'not_started') status, coalesce(m.corrected,false) corrected, m.last_practiced,
                   (select count(*) from questions q where q.node_id = n.id and (q.owner_id is null or q.owner_id = ?)) questions
            from curriculum_nodes n left join skill_mastery m on m.node_id = n.id and m.user_id = ? where n.curriculum_id = ? order by n.position, n.title""").param(u).param(u).param(id).query().listOfRows();
        List<Map<String, Object>> out = new ArrayList<>();
        for (var n : nodes) { var m = new LinkedHashMap<>(n); double eff = eff(n, now); m.put("effective", round(eff)); m.put("label", Mastery.label(eff, ((Number) n.get("attempts")).intValue())); m.put("mastery", round(((Number) n.get("mastery")).doubleValue())); out.add(m); }
        var edges = jdbc.sql("select e.prereq_id, e.node_id from curriculum_edges e join curriculum_nodes n on n.id = e.node_id where n.curriculum_id = ?").param(id).query().listOfRows();
        c.put("nodes", out); c.put("edges", edges); c.put("builtin", curriculum(u, id, false).get("owner_id") == null); return c;
    }
    private static double round(double v) { return Math.round(v * 100) / 100.0; }
    private static double eff(Map<String, Object> n, Instant now) {
        Object lp = n.get("last_practiced"); double days = lp instanceof java.sql.Timestamp t ? (now.toEpochMilli() - t.getTime()) / 86_400_000.0 : 0;
        return Mastery.effective(((Number) n.get("mastery")).doubleValue(), days);
    }

    // ---------- nodes and prerequisites (own curricula only) ----------
    @PostMapping("/curricula/{id}/nodes") public Map<String, Object> addNode(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); curriculum(u, id, true); String title = s(b.get("title"), 200, "title"); if (title == null) throw new ApiException(HttpStatus.BAD_REQUEST, "Give the topic a title");
        String kind = b.get("kind") == null ? "topic" : b.get("kind").toString(); if (!KINDS.contains(kind)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown kind");
        UUID parent = b.get("parentId") == null || b.get("parentId").toString().isBlank() ? null : UUID.fromString(b.get("parentId").toString());
        if (parent != null && jdbc.sql("select count(*) from curriculum_nodes where id = ? and curriculum_id = ?").param(parent).param(id).query(Long.class).single() == 0) throw new ApiException(HttpStatus.BAD_REQUEST, "Parent is not in this curriculum");
        if (jdbc.sql("select count(*) from curriculum_nodes where curriculum_id = ?").param(id).query(Long.class).single() >= 1000) throw new ApiException(HttpStatus.BAD_REQUEST, "At most 1000 topics per curriculum");
        Integer mins = b.get("estMinutes") == null || b.get("estMinutes").toString().isBlank() ? null : Integer.valueOf(b.get("estMinutes").toString()); if (mins != null && (mins < 0 || mins > 6000)) throw new ApiException(HttpStatus.BAD_REQUEST, "estMinutes must be 0-6000");
        jdbc.sql("insert into curriculum_nodes(curriculum_id, parent_id, kind, title, description, position, est_minutes, exam_relevance) values (?,?,?,?,?, (select coalesce(max(position),0)+1 from curriculum_nodes where curriculum_id = ?), ?, ?)").param(id).param(parent).param(kind).param(title).param(s(b.get("description"), 1000, "description")).param(id).param(mins).param(s(b.get("examRelevance"), 500, "examRelevance")).update();
        return detail(j, id);
    }
    @DeleteMapping("/nodes/{node}") public Map<String, Object> deleteNode(@AuthenticationPrincipal Jwt j, @PathVariable UUID node) { curriculumOfNode(uid(j), node, true); jdbc.sql("delete from curriculum_nodes where id = ?").param(node).update(); return Map.of("deleted", true); }

    @PostMapping("/nodes/{node}/prerequisites") public Map<String, Object> addPrereq(@AuthenticationPrincipal Jwt j, @PathVariable UUID node, @RequestBody Map<String, Object> b) {
        UUID u = uid(j), c = curriculumOfNode(u, node, true); UUID pre = UUID.fromString(String.valueOf(b.get("prerequisiteId")));
        if (jdbc.sql("select count(*) from curriculum_nodes where id = ? and curriculum_id = ?").param(pre).param(c).query(Long.class).single() == 0) throw new ApiException(HttpStatus.BAD_REQUEST, "Prerequisite is not in this curriculum");
        if (pre.equals(node) || reaches(node, pre)) throw new ApiException(HttpStatus.BAD_REQUEST, "That would make a loop: the topics would depend on each other");
        jdbc.sql("insert into curriculum_edges values (?,?) on conflict do nothing").param(pre).param(node).update(); return detail(j, c);
    }
    @DeleteMapping("/nodes/{node}/prerequisites/{pre}") public Map<String, Object> removePrereq(@AuthenticationPrincipal Jwt j, @PathVariable UUID node, @PathVariable UUID pre) { UUID c = curriculumOfNode(uid(j), node, true); jdbc.sql("delete from curriculum_edges where node_id = ? and prereq_id = ?").param(node).param(pre).update(); return detail(j, c); }
    /** True when `from` already leads to `target` through prerequisites-of (cycle check: does target depend, directly or not, on from?). */
    private boolean reaches(UUID from, UUID target) {
        Deque<UUID> q = new ArrayDeque<>(List.of(from)); Set<UUID> seen = new HashSet<>();
        while (!q.isEmpty()) { UUID x = q.poll(); if (!seen.add(x)) continue; for (UUID d : jdbc.sql("select node_id from curriculum_edges where prereq_id = ?").param(x).query(UUID.class).list()) { if (d.equals(target)) return true; q.add(d); } }
        return false;
    }

    // ---------- learner's own view of a topic ----------
    /** Self-report and correction. The learner can always override the estimate (ALIVE §14). */
    @PutMapping("/mastery/{node}") public Map<String, Object> selfReport(@AuthenticationPrincipal Jwt j, @PathVariable UUID node, @RequestBody Map<String, Object> b) {
        UUID u = uid(j), c = curriculumOfNode(u, node, false); jdbc.sql("insert into skill_mastery(user_id, node_id) values (?,?) on conflict do nothing").param(u).param(node).update();
        if (b.get("status") != null) { String st = b.get("status").toString(); if (!STATUSES.contains(st)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown status"); jdbc.sql("update skill_mastery set status = ?, updated_at = now() where user_id = ? and node_id = ?").param(st).param(u).param(node).update(); }
        if (b.containsKey("confidence")) { Integer cf = b.get("confidence") == null ? null : Integer.valueOf(b.get("confidence").toString()); if (cf != null && (cf < 1 || cf > 5)) throw new ApiException(HttpStatus.BAD_REQUEST, "confidence must be 1-5"); jdbc.sql("update skill_mastery set confidence = ?, updated_at = now() where user_id = ? and node_id = ?").param(cf).param(u).param(node).update(); }
        if (b.get("mastery") != null) { double m = Double.parseDouble(b.get("mastery").toString()); if (m < 0 || m > 1) throw new ApiException(HttpStatus.BAD_REQUEST, "mastery must be 0-1"); jdbc.sql("update skill_mastery set mastery = ?, corrected = true, last_practiced = now(), attempts = greatest(attempts, 1), updated_at = now() where user_id = ? and node_id = ?").param((float) m).param(u).param(node).update(); }
        return detail(j, c);
    }

    // ---------- questions ----------
    @PostMapping("/nodes/{node}/questions") public Map<String, Object> addQuestion(@AuthenticationPrincipal Jwt j, @PathVariable UUID node, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); curriculumOfNode(u, node, true); String prompt = s(b.get("prompt"), 1000, "prompt"); String ans = s(b.get("answer"), 300, "answer");
        if (!(b.get("choices") instanceof List<?> raw) || raw.size() < 2 || raw.size() > 6) throw new ApiException(HttpStatus.BAD_REQUEST, "Give 2 to 6 choices");
        List<String> ch = raw.stream().map(o -> s(o, 300, "choice")).toList(); if (prompt == null || ans == null || ch.contains(null) || new HashSet<>(ch).size() != ch.size() || !ch.contains(ans)) throw new ApiException(HttpStatus.BAD_REQUEST, "Write a question, distinct choices and mark one of them as the answer");
        int diff = b.get("difficulty") == null ? 2 : Integer.parseInt(b.get("difficulty").toString()); if (diff < 1 || diff > 3) throw new ApiException(HttpStatus.BAD_REQUEST, "difficulty must be 1-3");
        if (jdbc.sql("select count(*) from questions where owner_id = ? ").param(u).query(Long.class).single() >= 2000) throw new ApiException(HttpStatus.BAD_REQUEST, "Question limit reached");
        try { jdbc.sql("insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values (?,?,?,?::jsonb,?,?,?,false,'user')").param(node).param(u).param(prompt).param(json.writeValueAsString(ch)).param(ans).param(s(b.get("explanation"), 1000, "explanation")).param(diff).update(); } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid choices"); }
        return Map.of("added", true);
    }

    /** What the learner sees: shuffled choices, never the answer. */
    private Map<String, Object> present(Map<String, Object> q) {
        List<String> ch; try { ch = new ArrayList<>(json.readValue(q.get("ch").toString(), List.class)); } catch (Exception e) { ch = new ArrayList<>(); } Collections.shuffle(ch);
        var m = new LinkedHashMap<String, Object>(); m.put("id", q.get("id")); m.put("node_id", q.get("node_id")); m.put("prompt", q.get("prompt")); m.put("choices", ch); m.put("difficulty", q.get("difficulty")); m.put("verified", q.get("verified")); m.put("source", q.get("source")); return m;
    }
    private static final String QCOLS = "q.id, q.node_id, q.prompt, q.choices::text ch, q.difficulty, q.verified, q.source";

    @GetMapping("/nodes/{node}/practice") public Map<String, Object> practice(@AuthenticationPrincipal Jwt j, @PathVariable UUID node) {
        UUID u = uid(j); curriculumOfNode(u, node, false);
        var mm = jdbc.sql("select mastery, attempts from skill_mastery where user_id = ? and node_id = ?").param(u).param(node).query().listOfRows(); double m = mm.isEmpty() ? 0 : ((Number) mm.get(0).get("mastery")).doubleValue(); int want = m < 0.4 ? 1 : m < 0.75 ? 2 : 3;
        var rows = jdbc.sql("select " + QCOLS + " from questions q where q.node_id = ? and (q.owner_id is null or q.owner_id = ?) order by abs(q.difficulty - ?), (select count(*) from attempts a where a.user_id = ? and a.question_id = q.id), random() limit 1").param(node).param(u).param(want).param(u).query().listOfRows();
        if (rows.isEmpty()) return Map.of("question", Map.of(), "message", "No questions for this topic yet. You can add your own.");
        return Map.of("question", present(rows.get(0)));
    }

    /** Answer one question (practice or diagnostic). choice = the chosen text, or null for "I'm not sure yet" (counts as not yet correct). */
    @PostMapping("/questions/{qid}/answer") @Transactional public Map<String, Object> answer(@AuthenticationPrincipal Jwt j, @PathVariable UUID qid, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var q = jdbc.sql("select id, node_id, answer, explanation from questions where id = ? and (owner_id is null or owner_id = ?)").param(qid).param(u).query().listOfRows(); if (q.isEmpty()) throw nf();
        UUID node = (UUID) q.get(0).get("node_id"); curriculumOfNode(u, node, false); String choice = b.get("choice") == null ? null : b.get("choice").toString(); boolean ok = choice != null && choice.equals(q.get(0).get("answer"));
        int hints = b.get("hints") == null ? 0 : Math.max(0, Math.min(10, Integer.parseInt(b.get("hints").toString()))); UUID diag = null; String source = "practice";
        if (b.get("diagnosticId") != null) { diag = UUID.fromString(b.get("diagnosticId").toString()); if (jdbc.sql("select count(*) from diagnostics where id = ? and user_id = ? and status = 'open'").param(diag).param(u).query(Long.class).single() == 0) throw new ApiException(HttpStatus.BAD_REQUEST, "That diagnostic is not open"); source = "diagnostic"; }
        jdbc.sql("insert into skill_mastery(user_id, node_id) values (?,?) on conflict do nothing").param(u).param(node).update();
        var cur = jdbc.sql("select mastery, attempts from skill_mastery where user_id = ? and node_id = ? for update").param(u).param(node).query().singleRow(); int n = ((Number) cur.get("attempts")).intValue();
        double nm = Mastery.update(((Number) cur.get("mastery")).doubleValue(), n, ok, hints);
        jdbc.sql("update skill_mastery set mastery = ?, attempts = attempts + 1, correct = correct + ?, last_practiced = now(), corrected = false, status = case when status = 'not_started' then 'learning' else status end, updated_at = now() where user_id = ? and node_id = ?").param((float) nm).param(ok ? 1 : 0).param(u).param(node).update();
        jdbc.sql("insert into attempts(user_id, node_id, question_id, diagnostic_id, correct, hints, source) values (?,?,?,?,?,?,?)").param(u).param(node).param(qid).param(diag).param(ok).param(hints).param(source).update();
        Map<String, Object> out = new LinkedHashMap<>(); out.put("correct", ok); out.put("answer", q.get(0).get("answer")); out.put("explanation", q.get(0).get("explanation")); out.put("mastery", round(nm)); out.put("label", Mastery.label(nm, n + 1));
        if (diag != null) out.put("next", nextDiagnostic(u, diag));
        return out;
    }

    // ---------- diagnostic ----------
    @PostMapping("/curricula/{id}/diagnostic") @Transactional public Map<String, Object> startDiagnostic(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = uid(j); curriculum(u, id, false); UUID d = jdbc.sql("insert into diagnostics(user_id, curriculum_id) values (?,?) returning id").param(u).param(id).query(UUID.class).single();
        var next = nextDiagnostic(u, d); if (next.get("question") == null) { jdbc.sql("update diagnostics set status = 'done', finished_at = now() where id = ?").param(d).update(); }
        return Map.of("id", d, "next", next);
    }
    @GetMapping("/diagnostics/{id}") public Map<String, Object> diagnostic(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { UUID u = uid(j); if (jdbc.sql("select count(*) from diagnostics where id = ? and user_id = ?").param(id).param(u).query(Long.class).single() == 0) throw nf(); return Map.of("id", id, "next", nextDiagnostic(u, id)); }

    /** Walks the topics in prerequisite order. Two questions per topic at most: start at medium, go up after a correct answer, down after a miss.
     *  Topics whose prerequisite went poorly in this session are skipped ("review X first") instead of piling on questions. */
    private Map<String, Object> nextDiagnostic(UUID u, UUID diag) {
        UUID cid = jdbc.sql("select curriculum_id from diagnostics where id = ?").param(diag).query(UUID.class).single();
        var nodes = jdbc.sql("select n.id, n.title from curriculum_nodes n where n.curriculum_id = ? and exists (select 1 from questions q where q.node_id = n.id and (q.owner_id is null or q.owner_id = ?)) order by n.position").param(cid).param(u).query().listOfRows();
        var edges = jdbc.sql("select e.prereq_id, e.node_id from curriculum_edges e join curriculum_nodes n on n.id = e.node_id where n.curriculum_id = ?").param(cid).query().listOfRows();
        Map<UUID, List<UUID>> prereqs = new HashMap<>(); for (var e : edges) prereqs.computeIfAbsent((UUID) e.get("node_id"), k -> new ArrayList<>()).add((UUID) e.get("prereq_id"));
        var att = jdbc.sql("select a.node_id, a.question_id, a.correct from attempts a where a.diagnostic_id = ? order by a.created_at").param(diag).query().listOfRows();
        Map<UUID, List<Boolean>> res = new HashMap<>(); Map<UUID, Set<UUID>> asked = new HashMap<>(); int total = att.size();
        for (var a : att) { res.computeIfAbsent((UUID) a.get("node_id"), k -> new ArrayList<>()).add((Boolean) a.get("correct")); asked.computeIfAbsent((UUID) a.get("node_id"), k -> new HashSet<>()).add((UUID) a.get("question_id")); }
        // order topologically (stable): repeat passes picking nodes whose prerequisites are already placed
        List<Map<String, Object>> ordered = new ArrayList<>(); Set<Object> placed = new HashSet<>(); List<Map<String, Object>> left = new ArrayList<>(nodes);
        for (int pass = 0; pass < 30 && !left.isEmpty(); pass++) { var it = left.iterator(); while (it.hasNext()) { var n = it.next(); var pr = prereqs.getOrDefault((UUID) n.get("id"), List.of()); if (pr.stream().allMatch(p -> placed.contains(p) || nodes.stream().noneMatch(x -> x.get("id").equals(p)))) { ordered.add(n); placed.add(n.get("id")); it.remove(); } } }
        ordered.addAll(left);
        List<Map<String, Object>> skipped = new ArrayList<>();
        if (total >= 12) return finishDiag(u, diag, ordered, res, skipped);
        for (var n : ordered) {
            UUID nid = (UUID) n.get("id"); var r = res.getOrDefault(nid, List.of());
            String weak = prereqs.getOrDefault(nid, List.of()).stream().filter(p -> res.containsKey(p) && score(res.get(p)) < 0.4).map(p -> nodes.stream().filter(x -> x.get("id").equals(p)).map(x -> (String) x.get("title")).findFirst().orElse("a prerequisite")).findFirst().orElse(null);
            if (r.isEmpty() && weak != null) { skipped.add(Map.of("node_id", nid, "title", n.get("title"), "reason", "Review “" + weak + "” first")); continue; }
            if (r.size() >= 2) continue;
            int want = r.isEmpty() ? 2 : (r.get(r.size() - 1) ? 3 : 1);
            var rows = jdbc.sql("select " + QCOLS + " from questions q where q.node_id = ? and (q.owner_id is null or q.owner_id = ?) and q.id <> all (?::uuid[]) order by abs(q.difficulty - ?), random() limit 1").param(nid).param(u).param(asked.getOrDefault(nid, Set.of()).toArray(new UUID[0])).param(want).query().listOfRows();
            if (rows.isEmpty()) continue;
            Map<String, Object> out = new LinkedHashMap<>(); out.put("question", present(rows.get(0))); out.put("topic", n.get("title")); out.put("answered", total); out.put("done", false); return out;
        }
        return finishDiag(u, diag, ordered, res, skipped);
    }
    private static double score(List<Boolean> r) { return r.isEmpty() ? 1 : r.stream().filter(x -> x).count() / (double) r.size(); }
    private Map<String, Object> finishDiag(UUID u, UUID diag, List<Map<String, Object>> ordered, Map<UUID, List<Boolean>> res, List<Map<String, Object>> skipped) {
        jdbc.sql("update diagnostics set status = 'done', finished_at = coalesce(finished_at, now()) where id = ?").param(diag).update();
        List<Map<String, Object>> topics = new ArrayList<>();
        for (var n : ordered) { var r = res.get((UUID) n.get("id")); if (r == null) continue; var m = jdbc.sql("select mastery, attempts from skill_mastery where user_id = ? and node_id = ?").param(u).param(n.get("id")).query().singleRow();
            topics.add(Map.of("node_id", n.get("id"), "title", n.get("title"), "asked", r.size(), "correct", r.stream().filter(x -> x).count(), "label", Mastery.label(((Number) m.get("mastery")).doubleValue(), ((Number) m.get("attempts")).intValue()))); }
        Map<String, Object> out = new LinkedHashMap<>(); out.put("done", true); out.put("topics", topics); out.put("skipped", skipped);
        out.put("note", "This is a snapshot of what you know about these topics today, not a grade and not a measure of ability. You can correct any result, and it will change as you practise."); return out;
    }

    /** Suggestions: topics ready to learn (every prerequisite at least 'practicing') ordered by lowest current understanding, plus topics fading for lack of practice. */
    @GetMapping("/curricula/{id}/next") public Map<String, Object> next(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        var d = detail(j, id); @SuppressWarnings("unchecked") var nodes = (List<Map<String, Object>>) d.get("nodes"); @SuppressWarnings("unchecked") var edges = (List<Map<String, Object>>) d.get("edges");
        Map<Object, Map<String, Object>> byId = nodes.stream().collect(Collectors.toMap(n -> n.get("id"), n -> n)); Map<Object, List<Object>> pre = new HashMap<>(); for (var e : edges) pre.computeIfAbsent(e.get("node_id"), k -> new ArrayList<>()).add(e.get("prereq_id"));
        List<Map<String, Object>> ready = new ArrayList<>(), review = new ArrayList<>();
        for (var n : nodes) { if (!Set.of("topic", "subtopic", "objective").contains(n.get("kind")) || ((Number) n.get("questions")).intValue() == 0) continue; double e = ((Number) n.get("effective")).doubleValue(); int at = ((Number) n.get("attempts")).intValue();
            var weakPre = pre.getOrDefault(n.get("id"), List.of()).stream().map(byId::get).filter(Objects::nonNull).filter(p -> ((Number) p.get("effective")).doubleValue() < 0.5).toList();
            if (!weakPre.isEmpty()) { if (e < 0.7) review.add(Map.of("node_id", n.get("id"), "title", n.get("title"), "review_first", weakPre.stream().map(p -> p.get("title")).toList())); continue; }
            if (e < 0.7) ready.add(Map.of("node_id", n.get("id"), "title", n.get("title"), "label", n.get("label"), "effective", e, "reason", at == 0 ? "Not explored yet, and you are ready for it" : "A little more practice would help")); }
        ready.sort(Comparator.comparingDouble(m -> ((Number) m.get("effective")).doubleValue()));
        return Map.of("ready", ready.stream().limit(5).toList(), "review_first", review.stream().limit(5).toList());
    }
}
