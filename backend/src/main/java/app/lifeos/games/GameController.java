package app.lifeos.games;

import app.lifeos.ai.AiGateway;
import app.lifeos.ai.LlmClient;
import app.lifeos.ai.SafetyPolicy;
import app.lifeos.common.ApiException;
import app.lifeos.common.UserZone;
import app.lifeos.experience.ExperienceController;
import app.lifeos.workspace.WorkspaceService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Date;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * ALIVE A7: game sessions, daily challenges, time limits and custom schema-based games.
 * Custom games are data only (quiz, pairs, order): nothing a user or a model writes is ever run as code.
 */
@RestController
@RequestMapping("/api/v1")
public class GameController {
    static final int MAX_SESSION_SECONDS = 20 * 60;
    static final List<String[]> DAILY = List.of(new String[] { "sequence", "2" }, new String[] { "mathsprint", "2" }, new String[] { "sudoku", "1" });
    private final JdbcClient jdbc; private final UserZone zones; private final ObjectMapper json; private final AiGateway gateway; private final WorkspaceService workspaces;
    public GameController(JdbcClient jdbc, UserZone zones, ObjectMapper json, AiGateway gateway, WorkspaceService workspaces) { this.jdbc = jdbc; this.zones = zones; this.json = json; this.gateway = gateway; this.workspaces = workspaces; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }

    // ---------- limits ----------
    private Map<String, Object> prefs(UUID u) { jdbc.sql("insert into game_prefs(user_id, daily_limit_minutes) values (?, ?) on conflict do nothing").param(u).param(ExperienceController.safeMode(jdbc, u) ? 30 : 60).update(); var row = new LinkedHashMap<>(jdbc.sql("select daily_limit_minutes, enabled from game_prefs where user_id = ?").param(u).query().singleRow()); var gl = app.lifeos.family.Guardian.of(jdbc, u); if (gl.gamesDailyMinutes() != null) row.put("daily_limit_minutes", Math.min(((Number) row.get("daily_limit_minutes")).intValue(), gl.gamesDailyMinutes())); if (!gl.gamesAllowed()) row.put("enabled", false); row.put("guardian_limited", gl.linked() && (gl.gamesDailyMinutes() != null || !gl.gamesAllowed())); return row; }
    private int usedMinutes(UUID u) { LocalDate t = LocalDate.now(zones.of(u)); long secs = jdbc.sql("select coalesce(sum(least(coalesce(seconds,0), ?)),0) from game_sessions where user_id = ? and started_at >= ? and finished_at is not null").param(MAX_SESSION_SECONDS).param(u).param(java.sql.Timestamp.from(t.atStartOfDay(zones.of(u)).toInstant())).query(Long.class).single(); return (int) Math.ceil(secs / 60.0); }
    private Map<String, Object> time(UUID u) { var p = prefs(u); int limit = ((Number) p.get("daily_limit_minutes")).intValue(), used = usedMinutes(u); Map<String, Object> m = new LinkedHashMap<>(); m.put("limit_minutes", limit); m.put("used_minutes", used); m.put("minutes_left", Math.max(0, limit - used)); m.put("enabled", p.get("enabled")); return m; }

    @GetMapping("/me/games") public Map<String, Object> list(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); Map<String, Object> out = new LinkedHashMap<>(); out.put("games", GameEngine.GAMES); out.put("time", time(u));
        out.put("best", jdbc.sql("select game, max(score) best, max(stars) stars, count(*) played from game_sessions where user_id = ? and finished_at is not null group by game").param(u).query().listOfRows());
        out.put("note", "Games are for practice and fun. They do not measure intelligence, and there are no prizes, streak penalties or purchases.");
        out.put("custom", jdbc.sql("select id, type, title, source from custom_games where owner_id = ? order by created_at desc limit 50").param(u).query().listOfRows()); return out;
    }
    @PutMapping("/me/games/prefs") public Map<String, Object> savePrefs(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); boolean minor = ExperienceController.safeMode(jdbc, u); prefs(u);
        if (b.get("daily_limit_minutes") != null) { int v; try { v = Integer.parseInt(String.valueOf(b.get("daily_limit_minutes"))); } catch (NumberFormatException e) { throw bad("daily_limit_minutes must be a whole number"); } if (v < 5 || v > (minor ? 90 : 240)) throw bad("Daily game time must be 5 to " + (minor ? 90 : 240) + " minutes"); jdbc.sql("update game_prefs set daily_limit_minutes = ?, updated_at = now() where user_id = ?").param(v).param(u).update(); }
        if (b.get("enabled") != null) { boolean e = Boolean.TRUE.equals(b.get("enabled")); jdbc.sql("update game_prefs set enabled = ?, updated_at = now() where user_id = ?").param(e).param(u).update(); }
        return time(u);
    }
    @GetMapping("/me/games/daily") public Map<String, Object> daily(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); LocalDate t = LocalDate.now(zones.of(u)); List<Map<String, Object>> out = new ArrayList<>();
        for (String[] d : DAILY) { var done = jdbc.sql("select max(score) score, max(stars) stars from game_sessions where user_id = ? and mode = 'daily' and daily_date = ? and game = ? and finished_at is not null").param(u).param(Date.valueOf(t)).param(d[0]).query().singleRow(); var g = GameEngine.game(d[0]);
            out.add(Map.of("game", d[0], "name", g.name(), "level", Integer.parseInt(d[1]), "done", done.get("score") != null, "score", done.get("score") == null ? 0 : done.get("score"), "stars", done.get("stars") == null ? 0 : done.get("stars"))); }
        return Map.of("date", t.toString(), "challenges", out, "note", "Same puzzles for everyone today. Miss a day and nothing is lost.");
    }

    // ---------- sessions ----------
    @PostMapping("/me/games/sessions") @Transactional public Map<String, Object> start(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); String game = String.valueOf(b.get("game")); int level = b.get("level") == null ? 1 : Integer.parseInt(String.valueOf(b.get("level"))); if (level < 1 || level > 3) throw bad("level must be 1, 2 or 3");
        var t = time(u); if (!Boolean.TRUE.equals(t.get("enabled"))) throw new ApiException(HttpStatus.FORBIDDEN, "Games are switched off in your settings."); if (((Number) t.get("minutes_left")).intValue() <= 0) throw new ApiException(HttpStatus.FORBIDDEN, "You have used today's game time (" + t.get("limit_minutes") + " minutes). Come back tomorrow, or change the limit in game settings.");
        String mode = "daily".equals(b.get("mode")) ? "daily" : "free"; LocalDate today = LocalDate.now(zones.of(u)); long seed = new Random().nextLong() & 0xFFFFFFFFL; Date dd = null; UUID custom = null; Map<String, Object> pub;
        if ("custom".equals(game)) { custom = UUID.fromString(String.valueOf(b.get("customId"))); var c = jdbc.sql("select id, type, title, data::text as data from custom_games where id = ? and owner_id = ?").param(custom).param(u).query().listOfRows(); if (c.isEmpty()) throw nf(); level = 1; mode = "free"; pub = customPublic(c.get(0), seed); }
        else {
            if (GameEngine.game(game) == null) throw bad("Unknown game");
            if (mode.equals("daily")) { int idx = -1; for (int i = 0; i < DAILY.size(); i++) if (DAILY.get(i)[0].equals(game)) idx = i; if (idx < 0) throw bad("That game has no daily challenge"); level = Integer.parseInt(DAILY.get(idx)[1]); seed = today.toEpochDay() * 31 + idx; dd = Date.valueOf(today); }
            pub = GameEngine.puzzle(game, level, seed);
        }
        UUID id = jdbc.sql("insert into game_sessions(user_id, game, level, seed, mode, custom_id, daily_date) values (?,?,?,?,?,?,?) returning id").param(u).param(game).param(level).param(seed).param(mode).param(custom).param(dd).query(UUID.class).single();
        Map<String, Object> out = new LinkedHashMap<>(); out.put("sessionId", id); out.put("game", game); out.put("level", level); out.put("mode", mode); out.put("puzzle", pub); out.put("minutes_left", t.get("minutes_left")); out.put("max_minutes", MAX_SESSION_SECONDS / 60); return out;
    }
    private Map<String, Object> session(UUID u, UUID id) { var r = jdbc.sql("select id, game, level, seed, mode, custom_id, state::text as state, extract(epoch from (now() - started_at))::int as elapsed, finished_at from game_sessions where id = ? and user_id = ?").param(id).param(u).query().listOfRows(); if (r.isEmpty()) throw nf(); if (r.get(0).get("finished_at") != null) throw new ApiException(HttpStatus.CONFLICT, "That game is already finished."); return r.get(0); }
    private void finish(UUID id, int elapsed, Map<String, Object> res, Object state) {
        int secs = Math.min(elapsed, MAX_SESSION_SECONDS); String st; try { st = json.writeValueAsString(state); } catch (Exception e) { st = "[]"; }
        jdbc.sql("update game_sessions set finished_at = now(), seconds = ?, score = ?, stars = ?, state = ?::jsonb where id = ?").param(secs).param(((Number) res.getOrDefault("score", 0)).floatValue()).param(((Number) res.getOrDefault("stars", 0)).intValue()).param(st).param(id).update();
    }

    @PostMapping("/me/games/sessions/{id}/submit") @Transactional public Map<String, Object> submit(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var s = session(u, id); String game = (String) s.get("game"); int elapsed = ((Number) s.get("elapsed")).intValue(); Map<String, Object> res;
        try { if (game.equals("custom")) { var c = jdbc.sql("select type, title, data::text as data from custom_games where id = ?").param(s.get("custom_id")).query().listOfRows(); if (c.isEmpty()) throw nf(); res = customVerify(c.get(0), ((Number) s.get("seed")).longValue(), b); } else res = GameEngine.verify(game, ((Number) s.get("level")).intValue(), ((Number) s.get("seed")).longValue(), b, elapsed); }
        catch (ApiException e) { throw e; } catch (RuntimeException e) { throw bad("That answer could not be read: " + e.getMessage()); }
        if (Boolean.TRUE.equals(res.get("finished"))) finish(id, elapsed, res, List.of()); res = new LinkedHashMap<>(res); res.put("minutes_left", time(u).get("minutes_left")); return res;
    }
    @PostMapping("/me/games/sessions/{id}/move") @Transactional public Map<String, Object> move(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var s = session(u, id); String game = (String) s.get("game"); var def = GameEngine.game(game); if (def == null || !def.interactive()) throw bad("This game is not played move by move");
        List<Map<String, Object>> hist; try { hist = json.readValue(String.valueOf(s.get("state")), json.getTypeFactory().constructCollectionType(List.class, Map.class)); } catch (Exception e) { hist = new ArrayList<>(); }
        Map<String, Object> res; try { res = GameEngine.move(game, ((Number) s.get("level")).intValue(), ((Number) s.get("seed")).longValue(), hist, b); } catch (RuntimeException e) { throw bad(e.getMessage()); }
        hist.add(b); try { jdbc.sql("update game_sessions set state = ?::jsonb where id = ?").param(json.writeValueAsString(hist)).param(id).update(); } catch (Exception e) { throw bad("Could not save the move"); }
        if (Boolean.TRUE.equals(res.get("finished"))) finish(id, ((Number) s.get("elapsed")).intValue(), res, hist); res = new LinkedHashMap<>(res); res.put("minutes_left", time(u).get("minutes_left")); return res;
    }
    @GetMapping("/me/games/history") public List<Map<String, Object>> history(@AuthenticationPrincipal Jwt j) { return jdbc.sql("select id, game, level, mode, score, stars, seconds, started_at from game_sessions where user_id = ? and finished_at is not null order by started_at desc limit 50").param(uid(j)).query().listOfRows(); }

    // ---------- custom, schema-only games ----------
    @SuppressWarnings("unchecked")
    static Map<String, Object> validateCustom(ObjectMapper json, String type, Object data) {
        if (!(data instanceof Map<?, ?> d0)) throw bad("data must be an object"); Map<String, Object> d = (Map<String, Object>) d0; Map<String, Object> clean = new LinkedHashMap<>();
        switch (type) {
            case "quiz" -> { List<Map<String, Object>> out = new ArrayList<>(); if (!(d.get("items") instanceof List<?> items) || items.size() < 3 || items.size() > 20) throw bad("A quiz needs 3 to 20 items");
                for (Object o : items) { if (!(o instanceof Map<?, ?> m)) throw bad("Each item must be an object"); String p = txt(m.get("prompt"), 300, "prompt"), a = txt(m.get("answer"), 120, "answer"); if (!(m.get("choices") instanceof List<?> ch) || ch.size() < 2 || ch.size() > 6) throw bad("Each question needs 2 to 6 choices"); List<String> cs = ch.stream().map(x -> txt(x, 120, "choice")).distinct().toList(); if (cs.size() != ch.size() || !cs.contains(a)) throw bad("Choices must be different and include the answer"); out.add(Map.of("prompt", p, "choices", cs, "answer", a)); } clean.put("items", out); }
            case "pairs" -> { List<Map<String, Object>> out = new ArrayList<>(); if (!(d.get("pairs") instanceof List<?> ps) || ps.size() < 3 || ps.size() > 12) throw bad("Pairs needs 3 to 12 pairs"); Set<String> seenA = new HashSet<>(), seenB = new HashSet<>();
                for (Object o : ps) { if (!(o instanceof Map<?, ?> m)) throw bad("Each pair must be an object"); String a = txt(m.get("a"), 80, "a"), b = txt(m.get("b"), 80, "b"); if (!seenA.add(a) || !seenB.add(b)) throw bad("Each side of a pair must be different from the others"); out.add(Map.of("a", a, "b", b)); } clean.put("pairs", out); }
            case "order" -> { if (!(d.get("items") instanceof List<?> items) || items.size() < 3 || items.size() > 10) throw bad("Order needs 3 to 10 items"); List<String> l = items.stream().map(x -> txt(x, 120, "item")).toList(); if (new HashSet<>(l).size() != l.size()) throw bad("Items must be different"); clean.put("items", l); clean.put("hint", d.get("hint") == null ? "" : txt(d.get("hint"), 200, "hint")); }
            default -> throw bad("type must be quiz, pairs or order");
        }
        return clean;
    }
    private static String txt(Object o, int max, String f) { String s = o == null ? "" : o.toString().trim(); if (s.isEmpty() || s.length() > max) throw bad(f + " must be 1 to " + max + " characters"); return s; }

    @PostMapping("/me/games/custom") public Map<String, Object> createCustom(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); String type = String.valueOf(b.get("type")), title = txt(b.get("title"), 100, "title"); var clean = validateCustom(json, type, b.get("data")); return saveCustom(u, type, title, clean, "user");
    }
    private Map<String, Object> saveCustom(UUID u, String type, String title, Map<String, Object> clean, String source) {
        if (jdbc.sql("select count(*) from custom_games where owner_id = ?").param(u).query(Long.class).single() >= 100) throw bad("You can keep up to 100 custom games. Delete some first.");
        try { UUID id = jdbc.sql("insert into custom_games(owner_id, type, title, data, source) values (?,?,?,?::jsonb,?) returning id").param(u).param(type).param(title).param(json.writeValueAsString(clean)).param(source).query(UUID.class).single(); return Map.of("id", id, "type", type, "title", title, "source", source); } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw bad("Could not save"); }
    }
    @DeleteMapping("/me/games/custom/{id}") public Map<String, Object> deleteCustom(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { if (jdbc.sql("delete from custom_games where id = ? and owner_id = ?").param(id).param(uid(j)).update() == 0) throw nf(); return Map.of("deleted", true); }

    @PostMapping("/workspaces/{ws}/games/custom/generate") public Map<String, Object> generateCustom(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); String type = String.valueOf(b.get("type")); if (!Set.of("quiz", "pairs", "order").contains(type)) throw bad("type must be quiz, pairs or order"); String topic = txt(b.get("topic"), 150, "topic");
        var kind = SafetyPolicy.classify(topic); if (kind != SafetyPolicy.Kind.NONE) return Map.of("ok", true, "crisis", true, "message", SafetyPolicy.crisisReply(kind, "friend"));
        boolean minor = ExperienceController.safeMode(jdbc, u); String shape = switch (type) { case "quiz" -> "{\"items\":[{\"prompt\":string,\"choices\":[2-4 distinct strings],\"answer\":one of the choices}] }, 5 items"; case "pairs" -> "{\"pairs\":[{\"a\":string,\"b\":string}]}, 6 pairs, each a and b unique (e.g. term and meaning)"; default -> "{\"items\":[strings in the correct order], \"hint\":string}, 5 items"; };
        String sys = "Create a short educational game as DATA ONLY. Reply with ONLY a JSON object of this exact shape: " + shape + ". Use facts you are sure of. Age-appropriate" + (minor ? " for a child" : "") + ". No code, no links.";
        try { var r = gateway.complete(u, ws, "generate", "game", List.of(new LlmClient.Msg("system", sys), new LlmClient.Msg("user", "Topic: " + (minor ? SafetyPolicy.scrub(topic) : topic))), 1200, 0.5, false);
            String t = r.text(); int s = t.indexOf('{'), e = t.lastIndexOf('}'); if (s < 0 || e < s) throw bad("The AI reply was not in the expected format. Try again."); Object data; try { data = json.readValue(t.substring(s, e + 1), Map.class); } catch (Exception ex) { throw bad("The AI reply was not valid. Try again."); }
            var clean = validateCustom(json, type, data); var saved = new LinkedHashMap<>(saveCustom(u, type, "Game: " + topic, clean, "ai")); saved.put("ok", true); saved.put("note", "AI-made games are unverified. Check the answers before you rely on them."); return saved;
        } catch (ApiException e) { if (e.status() != HttpStatus.SERVICE_UNAVAILABLE && e.status() != HttpStatus.CONFLICT) throw e; return Map.of("ok", false, "error", e.getMessage()); }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> customPublic(Map<String, Object> c, long seed) {
        Map<String, Object> d; try { d = json.readValue(String.valueOf(c.get("data")), Map.class); } catch (Exception e) { throw bad("Game data is unreadable"); } Random r = new Random(seed); Map<String, Object> p = new LinkedHashMap<>(); p.put("type", c.get("type")); p.put("title", c.get("title"));
        switch (String.valueOf(c.get("type"))) {
            case "quiz" -> p.put("items", ((List<Map<String, Object>>) d.get("items")).stream().map(i -> { List<String> ch = new ArrayList<>((List<String>) i.get("choices")); Collections.shuffle(ch, r); return Map.of("prompt", i.get("prompt"), "choices", ch); }).toList());
            case "pairs" -> { var ps = (List<Map<String, Object>>) d.get("pairs"); List<String> right = new ArrayList<>(ps.stream().map(x -> (String) x.get("b")).toList()); Collections.shuffle(right, r); p.put("left", ps.stream().map(x -> x.get("a")).toList()); p.put("right", right); }
            default -> { List<String> it = new ArrayList<>((List<String>) d.get("items")); do Collections.shuffle(it, r); while (it.equals(d.get("items")) && it.size() > 1); p.put("items", it); p.put("hint", d.get("hint")); }
        }
        return p;
    }
    @SuppressWarnings("unchecked")
    private Map<String, Object> customVerify(Map<String, Object> c, long seed, Map<String, Object> sub) {
        Map<String, Object> d; try { d = json.readValue(String.valueOf(c.get("data")), Map.class); } catch (Exception e) { throw bad("Game data is unreadable"); } List<?> a = sub.get("answers") instanceof List<?> l ? l : List.of(); int ok = 0, total; List<String> wrong = new ArrayList<>();
        switch (String.valueOf(c.get("type"))) {
            case "quiz" -> { var items = (List<Map<String, Object>>) d.get("items"); total = items.size(); for (int i = 0; i < total; i++) if (i < a.size() && items.get(i).get("answer").equals(String.valueOf(a.get(i)))) ok++; else wrong.add(items.get(i).get("prompt") + " = " + items.get(i).get("answer")); }
            case "pairs" -> { var ps = (List<Map<String, Object>>) d.get("pairs"); total = ps.size(); for (int i = 0; i < total; i++) if (i < a.size() && ps.get(i).get("b").equals(String.valueOf(a.get(i)))) ok++; else wrong.add(ps.get(i).get("a") + " goes with " + ps.get(i).get("b")); }
            default -> { var items = (List<String>) d.get("items"); total = items.size(); for (int i = 0; i < total; i++) if (i < a.size() && items.get(i).equals(String.valueOf(a.get(i)))) ok++; else wrong.add("Position " + (i + 1) + ": " + items.get(i)); }
        }
        var m = new LinkedHashMap<>(GameEngine.res2(ok, total, wrong.isEmpty() ? "All correct." : "To review: " + String.join("; ", wrong))); return m;
    }
}
