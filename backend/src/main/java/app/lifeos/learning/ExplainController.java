package app.lifeos.learning;

import app.lifeos.ai.AiGateway;
import app.lifeos.ai.LlmClient;
import app.lifeos.ai.SafetyPolicy;
import app.lifeos.common.ApiException;
import app.lifeos.experience.ExperienceController;
import app.lifeos.workspace.WorkspaceService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * ALIVE A5: explanation engine (levels, re-teach), hint ladder, teach-back, exact maths checks, question generation, saved materials.
 * Models write words; this class checks numbers. Without AI everything except the free-text explanation and AI feedback still works.
 */
@RestController
@RequestMapping("/api/v1")
public class ExplainController {
    static final List<String> LEVELS = List.of("simple", "standard", "deep", "exam");
    static final Set<String> REASONS = Set.of("too_hard", "too_easy", "need_example", "different_way");
    private static final Pattern EQ = Pattern.compile("((?:\\(?\\d+(?:\\.\\d+)?(?:/\\d+)?\\)?\\s*[-+*/×÷]\\s*)+\\(?\\d+(?:\\.\\d+)?(?:/\\d+)?\\)?)\\s*=\\s*(-?\\d+(?:\\.\\d+)?(?:/\\d+)?)");
    private static final Set<String> STOP = Set.of("about", "which", "their", "there", "these", "those", "where", "other", "being", "using", "between", "because", "would", "could", "should", "while", "shows", "makes", "called", "means", "number", "numbers");
    private final JdbcClient jdbc; private final AiGateway gateway; private final WorkspaceService workspaces; private final ObjectMapper json;
    public ExplainController(JdbcClient jdbc, AiGateway gateway, WorkspaceService workspaces, ObjectMapper json) { this.jdbc = jdbc; this.gateway = gateway; this.workspaces = workspaces; this.json = json; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }

    // ---------- helpers ----------
    /** A node the user may read (their own curriculum or a built-in one), or throws 404. */
    private Map<String, Object> readableNode(UUID u, UUID node) {
        var r = jdbc.sql("select n.id, n.title, n.description, n.kind, n.parent_id, n.curriculum_id, c.owner_id, c.subject, c.grade, c.board from curriculum_nodes n join curricula c on c.id = n.curriculum_id where n.id = ? and (c.owner_id is null or c.owner_id = ?)").param(node).param(u).query().listOfRows();
        if (r.isEmpty()) throw nf(); return r.get(0);
    }
    private List<String> prereqTitles(UUID node) { return jdbc.sql("select p.title from curriculum_edges e join curriculum_nodes p on p.id = e.prereq_id where e.node_id = ? order by p.position").param(node).query(String.class).list(); }
    private List<String> dependentTitles(UUID node) { return jdbc.sql("select p.title from curriculum_edges e join curriculum_nodes p on p.id = e.node_id where e.prereq_id = ? order by p.position").param(node).query(String.class).list(); }
    private static String clean(Object o, int max, String field, boolean required) {
        String v = o == null ? "" : o.toString().trim(); if (required && v.isEmpty()) throw bad(field + " is required"); if (v.length() > max) throw bad(field + " is too long (max " + max + ")"); return v;
    }
    private String styleFor(UUID u) { return ExperienceController.safeMode(jdbc, u) ? "child" : "adult"; }

    /** Deterministic check of every "a op b = c" statement in a model reply. */
    static List<Map<String, Object>> verifyMath(String text) {
        List<Map<String, Object>> out = new ArrayList<>(); Matcher m = EQ.matcher(text == null ? "" : text);
        while (m.find() && out.size() < 20) {
            String expr = m.group(1).trim(), claimed = m.group(2);
            try { var exact = MathEval.eval(expr); boolean ok = exact.equals(MathEval.eval(claimed)); out.add(Map.of("expression", expr, "claimed", claimed, "correct", ok, "exact", exact.text())); } catch (RuntimeException e) { /* not arithmetic we can check */ }
        }
        return out;
    }

    // ---------- explanation engine ----------
    @PostMapping("/workspaces/{ws}/explain")
    public Map<String, Object> explain(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String level = b.get("level") == null ? "standard" : b.get("level").toString(); if (!LEVELS.contains(level)) throw bad("level must be one of " + LEVELS);
        String reason = b.get("notUnderstood") == null ? null : b.get("notUnderstood").toString(); if (reason != null && !REASONS.contains(reason)) throw bad("notUnderstood must be one of " + REASONS);
        Map<String, Object> node = b.get("nodeId") == null ? null : readableNode(u, UUID.fromString(b.get("nodeId").toString()));
        String topic = clean(b.get("topic"), 200, "topic", node == null); if (topic.isEmpty() && node != null) topic = String.valueOf(node.get("title"));
        if (SafetyPolicy.classify(topic) != SafetyPolicy.Kind.NONE) return Map.of("ok", true, "crisis", true, "text", SafetyPolicy.crisisReply(SafetyPolicy.classify(topic), "friend"), "provider", "built-in");
        String prev = clean(b.get("previous"), 3000, "previous", false);
        if (reason != null && (level.equals("simple") && reason.equals("too_hard"))) level = "simple";
        else if ("too_hard".equals(reason)) level = LEVELS.get(Math.max(0, LEVELS.indexOf(level) - 1)); else if ("too_easy".equals(reason)) level = LEVELS.get(Math.min(LEVELS.size() - 1, LEVELS.indexOf(level) + 1));

        Map<String, Object> outline = new LinkedHashMap<>(); outline.put("topic", topic);
        if (node != null) { outline.put("what", node.get("description")); outline.put("builds_on", prereqTitles((UUID) node.get("id"))); outline.put("leads_to", dependentTitles((UUID) node.get("id"))); }
        Map<String, Object> res = new LinkedHashMap<>(); res.put("level", level); res.put("outline", outline);

        boolean minor = ExperienceController.safeMode(jdbc, u);
        StringBuilder sys = new StringBuilder("You are a patient tutor. Explain the topic using this structure with short headings: What it is; Why it matters; How it works; Where it is used; When to use it (and when not); Who discovered or uses it (only if you are sure, otherwise skip); How it connects to what the learner already knows or learns next. End with one 'Check yourself' question. ");
        sys.append(switch (level) { case "simple" -> "Level: simple. Plain everyday words, short sentences, one familiar analogy, no jargon. Under 180 words. "; case "deep" -> "Level: deep. Include the reasoning behind the idea, edge cases and one common misconception. Under 450 words. "; case "exam" -> "Level: exam. Be precise, state definitions and formulas exactly, list typical question types and common mistakes. Under 350 words. "; default -> "Level: standard. Clear and friendly, one worked example. Under 280 words. "; });
        if (reason != null) sys.append(switch (reason) { case "too_hard" -> "The learner said the last explanation was too hard: start from the very basics and use a different analogy. "; case "too_easy" -> "The learner said the last explanation was too easy: go further. "; case "need_example" -> "The learner wants worked examples: give two, step by step. "; default -> "The learner did not understand: do NOT repeat the previous wording, explain it a different way. "; });
        sys.append("Never invent facts, sources or statistics. If you do arithmetic, write each step as 'a op b = c' with plain numbers so it can be checked. Be encouraging without praising ability; never label the learner. ");
        if (minor) sys.append("The learner is a child: age-appropriate only. ");
        if (node != null) { sys.append("Subject: ").append(node.get("subject")).append(", grade ").append(node.get("grade")).append(". "); var pre = prereqTitles((UUID) node.get("id")); if (!pre.isEmpty()) sys.append("They should already know: ").append(String.join(", ", pre)).append(". "); }
        jdbc.sql("select explanation_language from learner_profiles where user_id = ?").param(u).query().listOfRows().stream().findFirst().ifPresent(lp -> { if (lp.get("explanation_language") != null && !lp.get("explanation_language").toString().isBlank()) sys.append("Reply in ").append(lp.get("explanation_language")).append(". "); });
        List<LlmClient.Msg> msgs = new ArrayList<>(); msgs.add(new LlmClient.Msg("system", sys.toString()));
        String um = "Explain: " + (minor ? SafetyPolicy.scrub(topic) : topic) + (node != null && node.get("description") != null ? "\nSyllabus note: " + node.get("description") : "");
        if (!prev.isEmpty()) um += "\n\nPrevious explanation (the learner did not get it):\n" + (minor ? SafetyPolicy.scrub(prev) : prev);
        msgs.add(new LlmClient.Msg("user", um));
        try {
            var r = gateway.complete(u, ws, "explain", level, msgs, 900, 0.4, false);
            var checks = verifyMath(r.text()); res.put("ok", true); res.put("text", r.text()); res.put("provider", r.provider()); res.put("model", r.model()); res.put("paid", r.paid());
            res.put("math_checks", checks); if (checks.stream().anyMatch(c -> Boolean.FALSE.equals(c.get("correct")))) res.put("math_warning", "At least one calculation in this explanation is wrong (see the checks). Trust the checked value, not the text.");
            return res;
        } catch (ApiException e) { if (e.status() != HttpStatus.SERVICE_UNAVAILABLE && e.status() != HttpStatus.CONFLICT) throw e; res.put("ok", false); res.put("error", e.getMessage()); return res; }
    }

    // ---------- Socratic hint ladder (deterministic, no AI) ----------
    @PostMapping("/me/questions/{qid}/hint")
    public Map<String, Object> hint(@AuthenticationPrincipal Jwt j, @PathVariable UUID qid, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); int rung; try { rung = Integer.parseInt(String.valueOf(b.get("rung"))); } catch (NumberFormatException e) { throw bad("rung must be 1, 2 or 3"); } if (rung < 1 || rung > 3) throw bad("rung must be 1, 2 or 3");
        var q = jdbc.sql("select q.id, q.node_id, q.prompt, q.choices::text as choices, q.answer, q.explanation from questions q where q.id = ? and (q.owner_id is null or q.owner_id = ?)").param(qid).param(u).query().listOfRows(); if (q.isEmpty()) throw nf();
        var node = readableNode(u, (UUID) q.get(0).get("node_id")); Map<String, Object> out = new LinkedHashMap<>(); out.put("rung", rung); out.put("max_rung", 3);
        switch (rung) {
            case 1 -> { var pre = prereqTitles((UUID) node.get("id")); out.put("hint", "Read it once more and say in your own words what it is asking. What do you already know about " + node.get("title") + "?" + (pre.isEmpty() ? "" : " It may help to remember: " + String.join(", ", pre) + ".")); }
            case 2 -> { List<String> ch; try { ch = json.readValue(q.get(0).get("choices").toString(), json.getTypeFactory().constructCollectionType(List.class, String.class)); } catch (Exception e) { throw bad("Question data is unreadable"); }
                List<String> wrong = ch.stream().filter(c -> !c.equals(q.get(0).get("answer"))).sorted().toList(); if (wrong.isEmpty()) throw bad("No choice to remove"); String drop = wrong.get(Math.floorMod(qid.hashCode(), wrong.size())); out.put("hint", "One of these is not the answer: " + drop + ". Which of the others fits best?"); out.put("eliminate", drop); }
            default -> out.put("hint", q.get(0).get("explanation") == null ? "Try the idea from the topic notes, then check each choice against it." : "Here is the idea: " + q.get(0).get("explanation"));
        }
        out.put("note", "Using hints is fine. Send hints: " + rung + " with your answer so practice counts them fairly.");
        return out;
    }

    // ---------- teach-back ----------
    @PostMapping("/workspaces/{ws}/teachback")
    public Map<String, Object> teachback(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var node = readableNode(u, UUID.fromString(String.valueOf(b.get("nodeId")))); String text = clean(b.get("text"), 4000, "text", true);
        if (text.length() < 20) throw bad("Write at least a couple of sentences, as if teaching a friend");
        var kind = SafetyPolicy.classify(text); if (kind != SafetyPolicy.Kind.NONE) return Map.of("ok", true, "crisis", true, "feedback", SafetyPolicy.crisisReply(kind, "friend"), "provider", "built-in");
        String ref = (node.get("title") + " " + (node.get("description") == null ? "" : node.get("description"))).toLowerCase(Locale.ROOT);
        Set<String> key = new LinkedHashSet<>(); for (String w : ref.split("[^\\p{L}]+")) if (w.length() >= 5 && !STOP.contains(w)) key.add(w);
        String low = text.toLowerCase(Locale.ROOT); List<String> covered = key.stream().filter(low::contains).toList(), missing = key.stream().filter(k -> !low.contains(k)).toList();
        Map<String, Object> res = new LinkedHashMap<>(); res.put("topic", node.get("title")); res.put("covered_terms", covered); res.put("not_yet_mentioned", missing);
        res.put("note", "This is a word check only. It is not a grade. Explaining in your own words can be correct without these exact words.");
        boolean minor = ExperienceController.safeMode(jdbc, u);
        String sys = "You give feedback on a learner's own explanation of a topic. Reply with exactly: (1) One specific thing they explained well, quoting or pointing at their words. (2) One specific idea that is missing or unclear, as a question to think about, not the full answer. (3) One next step. No scores, no labels about ability, no flattery, under 120 words." + (minor ? " The learner is a child: be extra kind and simple." : "");
        List<LlmClient.Msg> msgs = List.of(new LlmClient.Msg("system", sys), new LlmClient.Msg("user", "Topic: " + node.get("title") + (node.get("description") == null ? "" : " (" + node.get("description") + ")") + "\n\nLearner's explanation:\n" + (minor ? SafetyPolicy.scrub(text) : text)));
        try { var r = gateway.complete(u, ws, "teachback", "feedback", msgs, 400, 0.3, false); res.put("ok", true); res.put("feedback", r.text()); res.put("provider", r.provider()); }
        catch (ApiException e) { if (e.status() != HttpStatus.SERVICE_UNAVAILABLE && e.status() != HttpStatus.CONFLICT) throw e; res.put("ok", false); res.put("error", e.getMessage()); }
        return res;
    }

    // ---------- exact maths ----------
    @PostMapping("/me/math/check")
    public Map<String, Object> math(@RequestBody Map<String, Object> b) {
        String expr = clean(b.get("expression"), 200, "expression", true); Map<String, Object> out = new LinkedHashMap<>();
        try { var v = MathEval.eval(expr); out.put("exact", v.text()); out.put("decimal", Math.round(v.value() * 1e9) / 1e9); out.put("expression", expr);
            if (b.get("claimed") != null && !b.get("claimed").toString().isBlank()) { var c = MathEval.eval(clean(b.get("claimed"), 100, "claimed", false)); out.put("claimed", b.get("claimed").toString().trim()); out.put("correct", v.equals(c)); }
        } catch (ArithmeticException | IllegalArgumentException e) { throw bad(e.getMessage()); }
        return out;
    }

    // ---------- question generation ----------
    @PostMapping("/workspaces/{ws}/nodes/{node}/generate")
    public Map<String, Object> generate(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID node, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); var n = readableNode(u, node);
        if (!u.equals(n.get("owner_id"))) throw new ApiException(HttpStatus.FORBIDDEN, "Built-in curricula are read-only. Copy it first, then add questions to your copy.");
        String kind = b.get("kind") == null ? "arithmetic" : b.get("kind").toString(); int count = b.get("count") == null ? 5 : Math.max(1, Math.min(10, Integer.parseInt(b.get("count").toString())));
        List<Map<String, Object>> made = new ArrayList<>();
        if (kind.equals("arithmetic")) {
            String op = b.get("op") == null ? "+" : b.get("op").toString(); if (!Set.of("+", "-", "*", "/").contains(op)) throw bad("op must be + - * or /");
            Random rnd = new Random(); int guard = 0;
            while (made.size() < count && guard++ < 200) {
                int a = 1 + rnd.nextInt(9), c = 1 + rnd.nextInt(9), bd = 2 + rnd.nextInt(8), dd = 2 + rnd.nextInt(8); if (a >= bd || c >= dd || java.math.BigInteger.valueOf(a).gcd(java.math.BigInteger.valueOf(bd)).intValue() != 1 || java.math.BigInteger.valueOf(c).gcd(java.math.BigInteger.valueOf(dd)).intValue() != 1 || bd == dd) continue;
                String expr = a + "/" + bd + " " + op + " " + c + "/" + dd; MathEval.Frac r; try { r = MathEval.eval(expr); } catch (RuntimeException e) { continue; }
                if (r.n().signum() <= 0) continue; String right = r.text(); LinkedHashSet<String> opts = new LinkedHashSet<>(); opts.add(right);
                for (String w : new String[] { (a + c) + "/" + (bd + dd), (a * c) + "/" + (bd + dd), (a + c) + "/" + Math.max(bd, dd), (a - c == 0 ? a + c : Math.abs(a - c)) + "/" + (bd * dd), (a * dd + c * bd + 1) + "/" + (bd * dd) }) { try { if (!MathEval.eval(w).equals(r)) opts.add(MathEval.eval(w).text()); } catch (RuntimeException e) { /* skip */ } if (opts.size() == 4) break; }
                if (opts.size() < 4) continue; List<String> ch = new ArrayList<>(opts); Collections.shuffle(ch, rnd);
                String expl = "Exact value of " + expr + " is " + right + " (calculated, not guessed). A common slip is combining numerators and denominators separately.";
                made.add(save(u, node, "What is " + expr + "? (give the simplest form)", ch, right, expl, 2, true, "generated"));
            }
        } else if (kind.equals("ai")) {
            String topic = n.get("title") + (n.get("description") == null ? "" : " - " + n.get("description"));
            String sys = "Write " + count + " multiple-choice questions for a learner. Reply with ONLY a JSON array, each item {\"prompt\":string,\"choices\":[4 distinct strings],\"answer\":one of the choices exactly,\"explanation\":string (1-2 sentences),\"difficulty\":1-3}. Use only facts you are certain of. No arithmetic that is hard to check. No trick questions.";
            try {
                var r = gateway.complete(u, ws, "generate", "questions", List.of(new LlmClient.Msg("system", sys), new LlmClient.Msg("user", "Topic: " + topic + "\nGrade: " + n.get("grade") + ", subject: " + n.get("subject"))), 1500, 0.5, false);
                String t = r.text(); int s = t.indexOf('['), e = t.lastIndexOf(']'); if (s < 0 || e < s) throw bad("The AI reply was not in the expected format. Try again.");
                List<Map<String, Object>> arr; try { arr = json.readValue(t.substring(s, e + 1), json.getTypeFactory().constructCollectionType(List.class, Map.class)); } catch (Exception ex) { throw bad("The AI reply was not valid JSON. Try again."); }
                for (var it : arr) { if (made.size() >= count) break; try {
                    String prompt = clean(it.get("prompt"), 500, "prompt", true), ans = clean(it.get("answer"), 200, "answer", true); List<?> chs = (List<?>) it.get("choices"); if (chs == null) continue;
                    List<String> ch = chs.stream().map(String::valueOf).map(String::trim).distinct().limit(6).toList(); if (ch.size() < 3 || !ch.contains(ans)) continue;
                    List<Map<String, Object>> mc = verifyMath(prompt + " = " + ans); if (!mc.isEmpty() && Boolean.FALSE.equals(mc.get(0).get("correct"))) continue;
                    int dif = it.get("difficulty") == null ? 2 : Math.max(1, Math.min(3, Integer.parseInt(it.get("difficulty").toString())));
                    made.add(save(u, node, prompt, ch, ans, it.get("explanation") == null ? null : clean(it.get("explanation"), 600, "explanation", false), dif, false, "ai")); } catch (RuntimeException ex) { /* skip bad item */ } }
                if (made.isEmpty()) throw bad("None of the AI questions passed checks. Try again or add your own.");
            } catch (ApiException e) { if (e.status() != HttpStatus.SERVICE_UNAVAILABLE && e.status() != HttpStatus.CONFLICT) throw e; return Map.of("ok", false, "error", e.getMessage(), "created", 0); }
        } else throw bad("kind must be arithmetic or ai");
        return Map.of("ok", true, "created", made.size(), "questions", made, "note", kind.equals("ai") ? "AI-written questions are unverified: check them before relying on them." : "Answers were calculated exactly.");
    }
    private Map<String, Object> save(UUID u, UUID node, String prompt, List<String> ch, String ans, String expl, int dif, boolean verified, String source) {
        String chj; try { chj = json.writeValueAsString(ch); } catch (Exception e) { throw bad("Bad choices"); }
        UUID id = jdbc.sql("insert into questions(node_id, owner_id, prompt, choices, answer, explanation, difficulty, verified, source) values (?,?,?,?::jsonb,?,?,?,?,?) returning id").param(node).param(u).param(prompt).param(chj).param(ans).param(expl).param(dif).param(verified).param(source).query(UUID.class).single();
        return Map.of("id", id, "prompt", prompt, "difficulty", dif, "verified", verified, "source", source);
    }

    // ---------- saved materials ----------
    @GetMapping("/me/materials") public List<Map<String, Object>> materials(@AuthenticationPrincipal Jwt j) { return jdbc.sql("select id, node_id, kind, title, body, level, created_at from learning_materials where user_id = ? order by created_at desc limit 200").param(uid(j)).query().listOfRows(); }
    @PostMapping("/me/materials") public Map<String, Object> saveMaterial(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); String kind = String.valueOf(b.get("kind")); if (!Set.of("explanation", "teachback", "questions", "summary", "cheatsheet").contains(kind)) throw bad("Unknown kind");
        UUID node = null; if (b.get("nodeId") != null) { node = UUID.fromString(b.get("nodeId").toString()); readableNode(u, node); }
        String title = clean(b.get("title"), 200, "title", true), body = clean(b.get("body"), 20000, "body", true), level = b.get("level") == null ? null : clean(b.get("level"), 20, "level", false);
        UUID id = jdbc.sql("insert into learning_materials(user_id, node_id, kind, title, body, level) values (?,?,?,?,?,?) returning id").param(u).param(node).param(kind).param(title).param(body).param(level).query(UUID.class).single(); return Map.of("id", id);
    }
    @DeleteMapping("/me/materials/{id}") public Map<String, Object> deleteMaterial(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { int n = jdbc.sql("delete from learning_materials where id = ? and user_id = ?").param(id).param(uid(j)).update(); if (n == 0) throw nf(); return Map.of("deleted", true); }
}
