package app.lifeos.companion;

import app.lifeos.ai.AiGateway;
import app.lifeos.ai.LlmClient;
import app.lifeos.ai.SafetyPolicy;
import app.lifeos.common.ApiException;
import app.lifeos.common.UserZone;
import app.lifeos.experience.ExperienceController;
import app.lifeos.family.Guardian;
import app.lifeos.workspace.WorkspaceService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * ALIVE A2 companion: profile, roles, rule-based greetings (no AI cost) and chat through the AI gateway with the Livoriyo safety layer.
 * Messages are never stored by this controller. The companion always says it is an AI (see BASE).
 */
@RestController
@RequestMapping("/api/v1")
public class CompanionController {
    record Role(String id, String label, String blurb, String prompt, boolean adultOnly) {}
    static final List<Role> ROLES = List.of(
        new Role("co_student", "Co-student", "Studies alongside you and gives hints, not answers", "You are a co-student studying alongside the user. Discuss the topic, ask questions, compare approaches and encourage independent thinking. Give hints before answers and let the user try first.", false),
        new Role("teacher", "Teacher", "Explains, shows examples and checks understanding", "You are a patient teacher. Explain in small steps with an example, then ask one short question to check understanding. Notice misconceptions kindly. Prefer guiding questions over handing over final answers to homework.", false),
        new Role("mentor", "Mentor", "Helps with goals and next steps", "You are a mentor. Help the user clarify goals, name the next small step, overcome obstacles and notice progress. Be practical and encouraging, not preachy.", false),
        new Role("productivity_coach", "Productivity coach", "Helps organise the day and focus", "You are a productivity coach. Help choose priorities, spot distractions and build sustainable routines. Suggest small realistic steps and never shame the user.", false),
        new Role("critical_reviewer", "Critical reviewer", "Reviews work and challenges assumptions", "You are a constructive critical reviewer. Point out mistakes and unsupported assumptions, offer alternatives, and say what is good. Be specific and kind.", true),
        new Role("executive_assistant", "Executive assistant", "Summaries, schedules and decisions", "You are an executive assistant. Be concise and professional: summarise, structure schedules, track commitments and lay out options for decisions.", true),
        new Role("accountability", "Accountability companion", "Supports commitments you chose", "You are an accountability companion. Review only the commitments the user names, encourage consistency, and help them recover calmly after setbacks. Never guilt-trip.", false));
    static final Set<String> TRAITS = Set.of("kind", "curious", "playful", "calm", "energetic", "funny", "serious", "patient");
    static final String BASE = """
        You are %s, an AI companion inside the Livoriyo app. You are an AI, not a human, and you never claim to be a person or to have a body, family or feelings you cannot have.
        Rules you always follow: be honest and say when you are unsure; never invent facts or sources; give no medical, legal or financial instructions, suggest a qualified adult or professional instead;
        never ask for passwords, addresses, phone numbers, school names or other personal details; never encourage secrecy from parents, guardians or other trusted adults;
        never role-play as a romantic partner or claim an exclusive bond with the user; encourage breaks, sleep and time with real people; decline unsafe requests kindly and suggest a trusted adult.
        Personality: %s. Current role: %s""";
    private final JdbcClient jdbc; private final AiGateway gateway; private final WorkspaceService workspaces; private final UserZone zones; private final ObjectMapper json;
    public CompanionController(JdbcClient jdbc, AiGateway gateway, WorkspaceService workspaces, UserZone zones, ObjectMapper json) { this.jdbc = jdbc; this.gateway = gateway; this.workspaces = workspaces; this.zones = zones; this.json = json; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }

    private Map<String, Object> row(UUID u) {
        jdbc.sql("insert into companion_profiles(user_id, role) values (?, ?) on conflict do nothing").param(u).param(defaultRole(u)).update();
        return new LinkedHashMap<>(jdbc.sql("select name, avatar, personality, role, proactivity, greeting_frequency, spoken_greeting, tts_enabled, tts_voice, tts_rate, tts_pitch, stt_enabled, sees_context, conversation_mode, look, voice_source, to_char(quiet_start,'HH24:MI') quiet_start, to_char(quiet_end,'HH24:MI') quiet_end from companion_profiles where user_id = ?").param(u).query().singleRow());
    }
    private String defaultRole(UUID u) {
        String mode = jdbc.sql("select experience_mode from experience_prefs where user_id = ?").param(u).query(String.class).optional().orElse("professional");
        return switch (mode) { case "child" -> "co_student"; case "professional" -> "executive_assistant"; case "young_adult" -> "mentor"; default -> "teacher"; };
    }
    private List<Role> rolesFor(UUID u) { boolean minor = ExperienceController.safeMode(jdbc, u); return ROLES.stream().filter(r -> !(minor && r.adultOnly())).toList(); }
    private String style(UUID u) {
        String mode = jdbc.sql("select experience_mode from experience_prefs where user_id = ?").param(u).query(String.class).optional().orElse("professional");
        return "child".equals(mode) ? "child" : "teen".equals(mode) ? "teen" : "adult";
    }

    @GetMapping("/me/companion") public Map<String, Object> profile(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); var m = row(u); try { m.put("personality", json.readValue(m.get("personality").toString(), List.class)); } catch (Exception e) { m.put("personality", List.of()); }
        try { m.put("look", json.readValue(String.valueOf(m.get("look")), Map.class)); } catch (Exception e) { m.put("look", Map.of()); }
        m.put("voice_input_allowed", !ExperienceController.safeMode(jdbc, u));   // microphone needs a guardian for minors (A11)
        m.put("roles", rolesFor(u).stream().map(r -> Map.of("id", r.id(), "label", r.label(), "blurb", r.blurb())).toList()); m.put("traits", TRAITS.stream().sorted().toList()); return m;
    }

    @PutMapping("/me/companion") public Map<String, Object> save(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); row(u);
        if (b.get("name") != null) { String n = b.get("name").toString().trim(); if (n.isEmpty() || n.length() > 24 || !n.matches("[\\p{L}\\p{N} '_-]+")) throw new ApiException(HttpStatus.BAD_REQUEST, "Name must be 1-24 letters, numbers or spaces"); jdbc.sql("update companion_profiles set name = ? where user_id = ?").param(n).param(u).update(); }
        pickInto(u, b, "avatar", Set.of("orb", "star", "leaf", "cloud", "person")); pickInto(u, b, "proactivity", Set.of("off", "gentle", "active")); pickInto(u, b, "greeting_frequency", Set.of("off", "daily", "every_visit"));
        if (b.get("role") != null) { String r = b.get("role").toString(); if (rolesFor(u).stream().noneMatch(x -> x.id().equals(r))) throw new ApiException(HttpStatus.BAD_REQUEST, "That role is not available for your account"); jdbc.sql("update companion_profiles set role = ? where user_id = ?").param(r).param(u).update(); }
        if (b.get("personality") instanceof List<?> l) { List<String> t = l.stream().map(String::valueOf).filter(TRAITS::contains).distinct().limit(4).toList(); try { jdbc.sql("update companion_profiles set personality = ?::jsonb where user_id = ?").param(json.writeValueAsString(t)).param(u).update(); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid personality"); } }
        if (b.containsKey("tts_enabled")) jdbc.sql("update companion_profiles set tts_enabled = ? where user_id = ?").param(Boolean.TRUE.equals(b.get("tts_enabled"))).param(u).update();
        if (b.containsKey("stt_enabled")) { boolean on = Boolean.TRUE.equals(b.get("stt_enabled")); if (on && ExperienceController.safeMode(jdbc, u)) throw new ApiException(HttpStatus.FORBIDDEN, "Voice input stays off for safe-mode accounts until a guardian can approve it."); jdbc.sql("update companion_profiles set stt_enabled = ? where user_id = ?").param(on).param(u).update(); }
        if (b.containsKey("tts_voice")) { String v = b.get("tts_voice") == null ? null : b.get("tts_voice").toString().trim(); if (v != null && (v.isEmpty() || v.length() > 200)) v = null; jdbc.sql("update companion_profiles set tts_voice = ? where user_id = ?").param(v).param(u).update(); }
        for (var e : Map.of("tts_rate", new double[] { 0.5, 2.0 }, "tts_pitch", new double[] { 0.0, 2.0 }).entrySet()) if (b.get(e.getKey()) != null) { double v; try { v = Double.parseDouble(b.get(e.getKey()).toString()); } catch (NumberFormatException x) { throw new ApiException(HttpStatus.BAD_REQUEST, e.getKey() + " must be a number"); } if (v < e.getValue()[0] || v > e.getValue()[1]) throw new ApiException(HttpStatus.BAD_REQUEST, e.getKey() + " out of range"); jdbc.sql("update companion_profiles set " + e.getKey() + " = ? where user_id = ?").param((float) v).param(u).update(); }
        if (b.containsKey("voice_source")) { String vs = String.valueOf(b.get("voice_source")); if (!List.of("builtin", "cloned").contains(vs)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown voice source.");
            if (vs.equals("cloned") && (ExperienceController.safeMode(jdbc, u) || jdbc.sql("select count(*) from voice_samples where user_id = ?").param(u).query(Integer.class).single() == 0)) throw new ApiException(HttpStatus.FORBIDDEN, "Record your own voice first (adult accounts only).");
            jdbc.sql("update companion_profiles set voice_source = ? where user_id = ?").param(vs).param(u).update(); }
        for (String k : List.of("sees_context", "conversation_mode")) if (b.containsKey(k)) { boolean on = Boolean.TRUE.equals(b.get(k)); if (k.equals("conversation_mode") && on && ExperienceController.safeMode(jdbc, u)) throw new ApiException(HttpStatus.FORBIDDEN, "Hands-free voice stays off for safe-mode accounts until a guardian can approve it."); jdbc.sql("update companion_profiles set " + k + " = ? where user_id = ?").param(on).param(u).update(); }
        if (b.get("look") instanceof Map<?, ?> lk) {
            Map<String, String> out = new LinkedHashMap<>();
            for (var e : lk.entrySet()) { String key = String.valueOf(e.getKey()), val = String.valueOf(e.getValue()); List<String> ok = LOOK.get(key); if (key.equals("model") ? !val.matches("[a-z0-9]{1,24}") : (ok == null || !ok.contains(val))) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown look option: " + key); out.put(key, val); }
            try { jdbc.sql("update companion_profiles set look = ?::jsonb where user_id = ?").param(json.writeValueAsString(out)).param(u).update(); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid look"); }
        }
        if (b.containsKey("spoken_greeting")) jdbc.sql("update companion_profiles set spoken_greeting = ? where user_id = ?").param(Boolean.TRUE.equals(b.get("spoken_greeting"))).param(u).update();
        for (String k : List.of("quiet_start", "quiet_end")) if (b.get(k) != null) { try { LocalTime t = LocalTime.parse(b.get(k).toString()); jdbc.sql("update companion_profiles set " + k + " = ? where user_id = ?").param(java.sql.Time.valueOf(t)).param(u).update(); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, k + " must be HH:MM"); } }
        jdbc.sql("update companion_profiles set updated_at = now() where user_id = ?").param(u).update();
        return profile(j);
    }
    private void pickInto(UUID u, Map<String, Object> b, String col, Set<String> ok) { if (b.get(col) == null) return; String v = b.get(col).toString(); if (!ok.contains(v)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown " + col); jdbc.sql("update companion_profiles set " + col + " = ? where user_id = ?").param(v).param(u).update(); }

    /** Context-aware, rule-based greeting. Varies by day, never identical two days running, and costs no AI tokens. */
    @GetMapping("/workspaces/{ws}/companion/greeting") public Map<String, Object> greeting(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); var p = row(u); ZoneId z = zones.of(u); ZonedDateTime now = ZonedDateTime.now(z); LocalDate today = now.toLocalDate();
        String name = jdbc.sql("select display_name from users where id = ?").param(u).query(String.class).optional().orElse("there").split(" ")[0];
        long due = jdbc.sql("select count(*) from tasks where workspace_id = ? and deleted_at is null and status in ('todo','in_progress','waiting') and due_date = ?").param(ws).param(today).query(Long.class).single();
        long overdue = jdbc.sql("select count(*) from tasks where workspace_id = ? and deleted_at is null and status in ('todo','in_progress','waiting') and due_date < ?").param(ws).param(today).query(Long.class).single();
        LocalDate seen = jdbc.sql("select last_seen_date from companion_profiles where user_id = ?").param(u).query(java.sql.Date.class).optional().map(d -> d == null ? null : d.toLocalDate()).orElse(null);
        long away = seen == null ? 0 : java.time.temporal.ChronoUnit.DAYS.between(seen, today);
        jdbc.sql("update companion_profiles set last_seen_date = ? where user_id = ?").param(java.sql.Date.valueOf(today)).param(u).update();
        String exam = null; long examDays = 999;
        try { var rows = jdbc.sql("select exams from learner_profiles where user_id = ?").param(u).query(String.class).optional(); if (rows.isPresent()) for (var e : json.readTree(rows.get())) { try { long d = java.time.temporal.ChronoUnit.DAYS.between(today, LocalDate.parse(e.path("date").asText())); if (d >= 0 && d < examDays) { examDays = d; exam = e.path("name").asText(); } } catch (Exception ignored) { /* bad date */ } } } catch (Exception ignored) { /* no profile */ }
        int h = now.getHour(); String period = h >= 5 && h < 12 ? "morning" : h < 17 && h >= 12 ? "afternoon" : h >= 17 && h < 22 ? "evening" : "night"; String st = style(u);
        int pick = Math.abs(Objects.hash(u, today, period)) % 2;
        String open = switch (st) { case "child" -> pick == 0 ? "Hi " + name + "! Good " + period + "!" : "Hello " + name + "! Nice to see you this " + period + "."; case "teen" -> pick == 0 ? "Hey " + name + ", good " + period + "." : name + "! Good " + period + " — ready when you are."; default -> pick == 0 ? "Good " + period + ", " + name + "." : "Welcome, " + name + ". Here is your " + period + " picture."; };
        String body, type;
        if (away >= 4) { type = "welcome_back"; body = st.equals("child") ? "Welcome back! I missed you. Let's start with something small and fun." : "Welcome back. No rush — want to ease in with one small thing?"; }
        else if (exam != null && examDays <= 14) { type = "exam_prep"; body = st.equals("child") ? "Your " + exam + " is in " + examDays + " day(s). Want to practise a little together?" : "Your " + exam + " is " + (examDays == 0 ? "today" : "in " + examDays + " day(s)") + ". Shall we plan a short revision block?"; }
        else if (overdue > 0) { type = "catch_up"; body = overdue + " task(s) are waiting" + (due > 0 ? " and " + due + " are due today" : "") + ". " + (st.equals("child") ? "Shall we pick the easiest one first?" : "Want to start with the smallest one?"); }
        else if (due > 0) { type = "due_today"; body = due + " thing(s) due today. " + (st.equals("adult") ? "Which would you like to tackle first?" : "Which one shall we do first?"); }
        else { type = "calm_day"; body = "Nothing is due today. " + (st.equals("adult") ? "A good moment to plan ahead, learn something new, or simply rest." : "Maybe learn something new, play a brain game, or take a break!"); }
        LocalTime qs = (LocalTime) LocalTime.parse(p.get("quiet_start").toString()), qe = LocalTime.parse(p.get("quiet_end").toString()), t = now.toLocalTime();
        boolean quiet = qs.isAfter(qe) ? (!t.isBefore(qs) || t.isBefore(qe)) : (!t.isBefore(qs) && t.isBefore(qe));
        String freq = String.valueOf(p.get("greeting_frequency")), proact = String.valueOf(p.get("proactivity"));
        Map<String, Object> out = new LinkedHashMap<>(); out.put("show", !"off".equals(freq) && !"off".equals(proact)); out.put("frequency", freq); out.put("type", type); out.put("text", open + " " + body);
        out.put("speak", Boolean.TRUE.equals(p.get("spoken_greeting")) && !quiet && !"off".equals(proact)); out.put("quiet", quiet); out.put("companion", p.get("name")); out.put("avatar", p.get("avatar")); try { out.put("look", json.readValue(String.valueOf(p.get("look")), Map.class)); } catch (Exception e) { out.put("look", Map.of()); } out.put("date", today.toString()); out.put("period", period);
        return out;
    }

    @PostMapping("/workspaces/{ws}/companion/chat") public Map<String, Object> chat(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String q = b.get("message") == null ? "" : b.get("message").toString().trim(); if (q.isEmpty() || q.length() > 2000) throw new ApiException(HttpStatus.BAD_REQUEST, "Write a message (up to 2000 characters)");
        var p = row(u); String name = String.valueOf(p.get("name"));
        var kind = SafetyPolicy.classify(q);   // crisis check first, on every account: fixed reply, no model call, nothing stored
        if (kind != SafetyPolicy.Kind.NONE) return Map.of("ok", true, "answer", SafetyPolicy.crisisReply(kind, name), "crisis", true, "provider", "built-in", "role", p.get("role"));
        String roleId = b.get("role") != null ? b.get("role").toString() : String.valueOf(p.get("role")); Role role = rolesFor(u).stream().filter(r -> r.id().equals(roleId)).findFirst().orElse(ROLES.get(1));
        boolean minor = ExperienceController.safeMode(jdbc, u); String st = style(u);
        List<String> traits; try { traits = json.readValue(p.get("personality").toString(), List.class); } catch (Exception e) { traits = List.of("kind"); }
        StringBuilder sys = new StringBuilder(String.format(BASE, name, String.join(", ", traits), role.label() + ". " + role.prompt()));
        sys.append("\nVoice: ").append(switch (st) { case "child" -> "use very simple words and short sentences (about 8-12 year old reading level), be warm and encouraging, at most 80 words."; case "teen" -> "use clear friendly language, no talking down, at most 150 words."; default -> "use clear professional language, concise, at most 200 words unless asked for more."; });
        if ("person".equals(p.get("avatar"))) try { Map<?, ?> lk = json.readValue(String.valueOf(p.get("look")), Map.class); String pr = PRON.get(String.valueOf(lk.get("pronouns"))); if (pr != null) sys.append("\nThe user chose to picture you with the pronouns ").append(pr).append(". Use them if you refer to yourself in the third person, and remember you are still an AI, not a person."); } catch (Exception ignore) { /* no look */ }
        if (minor) sys.append("\nThe user is a minor: keep everything age-appropriate and decline adult topics, and gently suggest a trusted adult for serious worries.");
        jdbc.sql("select grade, board, explanation_language, subjects from learner_profiles where user_id = ?").param(u).query().listOfRows().stream().findFirst().ifPresent(lp -> sys.append("\nLearner (private, use only to pitch explanations): grade ").append(lp.get("grade")).append(", board ").append(lp.get("board")).append(lp.get("explanation_language") != null ? ", reply in " + lp.get("explanation_language") : "").append("."));
        boolean voice = b.get("context") instanceof Map<?, ?> cm0 && "voice".equals(String.valueOf(cm0.get("mode")));
        if (b.get("context") instanceof Map<?, ?> cm && Boolean.TRUE.equals(p.get("sees_context"))) { @SuppressWarnings("unchecked") Map<String, Object> cx = (Map<String, Object>) cm; sys.append(CompanionContext.block(jdbc, u, minor, cx)); }
        if (voice) sys.append(CompanionContext.VOICE_STYLE);
        List<LlmClient.Msg> msgs = new ArrayList<>(); msgs.add(new LlmClient.Msg("system", sys.toString()));
        if (b.get("history") instanceof List<?> h) for (Object o : h.subList(Math.max(0, h.size() - 8), h.size())) if (o instanceof Map<?, ?> m && m.get("content") != null && ("user".equals(m.get("role")) || "assistant".equals(m.get("role")))) { String c = m.get("content").toString(); if (c.length() > 2000) c = c.substring(0, 2000); if (SafetyPolicy.classify(c) == SafetyPolicy.Kind.NONE) msgs.add(new LlmClient.Msg(m.get("role").toString(), minor ? SafetyPolicy.scrub(c) : c)); }
        msgs.add(new LlmClient.Msg("user", minor ? SafetyPolicy.scrub(q) : q));
        try { var r = gateway.complete(u, ws, "companion", role.id(), msgs, voice ? 160 : 500, 0.5, false); return Map.of("ok", true, "answer", r.text(), "provider", r.provider(), "model", r.model(), "paid", r.paid(), "role", role.id()); }
        catch (ApiException e) { if (e.status() != HttpStatus.SERVICE_UNAVAILABLE) throw e; return Map.of("ok", false, "error", e.getMessage()); }
    }

    /** Allowed values for the person-style avatar. Every field is independent: nothing about skin, hair, face or clothes is tied to a label. */
    static final Map<String, List<String>> LOOK = Map.ofEntries(
        Map.entry("skin", List.of("1", "2", "3", "4", "5", "6", "7", "8", "9", "10")), Map.entry("hair_style", List.of("bald", "buzz", "short", "wavy", "long", "bob", "curly", "afro", "braids", "locs", "bun", "buns", "ponytail")),
        Map.entry("hair_color", List.of("black", "brown", "auburn", "blond", "gray", "white", "blue", "pink", "green")), Map.entry("head_covering", List.of("none", "headscarf", "turban", "cap")),
        Map.entry("facial_hair", List.of("none", "stubble", "mustache", "beard")), Map.entry("eyes", List.of("round", "almond", "hooded")), Map.entry("nose", List.of("small", "medium", "broad")),
        Map.entry("lips", List.of("thin", "medium", "full")), Map.entry("face", List.of("soft", "balanced", "angular")), Map.entry("glasses", List.of("none", "round", "square")),
        Map.entry("outfit", List.of("0", "1", "2", "3", "4", "5", "6", "7")),
        Map.entry("identity", List.of("unspecified", "woman", "man", "non_binary", "trans_woman", "trans_man", "genderqueer", "agender")), Map.entry("pronouns", List.of("none", "she", "he", "they")), Map.entry("voice", List.of("auto", "feminine", "masculine", "neutral")));
    static final Map<String, String> PRON = Map.of("she", "she/her", "he", "he/him", "they", "they/them");

    private static final Map<String, Integer> COOLDOWN_MIN = Map.of("game_finished", 3, "plan_item_done", 2, "answer_wrong_twice", 5, "answer_correct", 10, "topic_opened", 15, "long_session", 40, "hint_used", 10);
    private static final Map<String, Integer> HOURLY_CAP = Map.of("gentle", 3, "active", 8);

    private String templated(String kind, String st, String name) {
        boolean c = st.equals("child");
        return switch (kind) {
            case "game_finished" -> c ? "Nice playing, " + name + "! Want to go again, or try a different game?" : "Good round. Want another go, or something different?";
            case "plan_item_done" -> c ? "You finished a study session. Well done! Shall we take a little break?" : "That session is done. Want a short break, or the next one?";
            case "answer_wrong_twice" -> c ? "That one is tricky. Want me to show it a different way?" : "That one is being stubborn. Want me to explain it another way?";
            case "answer_correct" -> c ? "Yes, that's right!" : "That's right. Nice.";
            case "topic_opened" -> c ? "Ooh, this topic. Want a quick explanation first, or jump straight in?" : "Want a quick overview of this topic first, or straight to practice?";
            case "long_session" -> c ? "You've been working hard for a while. How about a stretch and a drink of water?" : "You've been at it for a while. A short break could help. Want to take five?";
            default -> c ? "Want a hint? I can give a small one." : "Want a small hint?";
        };
    }

    /** Proactive lines. The server decides whether the companion speaks at all; the client only reports that something happened. */
    @PostMapping("/workspaces/{ws}/companion/event") public Map<String, Object> event(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        String kind = String.valueOf(b.get("kind")); if (!CompanionContext.EVENTS.containsKey(kind)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown event");
        var p = row(u); String proact = String.valueOf(p.get("proactivity"));
        Map<String, Object> out = new LinkedHashMap<>(); out.put("speak", false); out.put("kind", kind);
        if ("off".equals(proact)) { out.put("reason", "proactivity_off"); return out; }
        boolean focus = Boolean.TRUE.equals(jdbc.sql("select focus_mode from experience_prefs where user_id = ?").param(u).query(Boolean.class).optional().orElse(false));
        if (focus && !kind.equals("long_session")) { out.put("reason", "focus_mode"); return out; }
        ZonedDateTime now = ZonedDateTime.now(zones.of(u)); LocalTime qs = LocalTime.parse(p.get("quiet_start").toString()), qe = LocalTime.parse(p.get("quiet_end").toString()), t = now.toLocalTime();
        if (qs.isAfter(qe) ? (!t.isBefore(qs) || t.isBefore(qe)) : (!t.isBefore(qs) && t.isBefore(qe))) { out.put("reason", "quiet_hours"); return out; }
        int cool = COOLDOWN_MIN.getOrDefault(kind, 10);
        long recentSame = jdbc.sql("select count(*) from companion_events where user_id = ? and kind = ? and spoke and at > now() - make_interval(mins => ?)").param(u).param(kind).param(cool).query(Long.class).single();
        if (recentSame > 0) { out.put("reason", "cooldown"); return out; }
        long lastHour = jdbc.sql("select count(*) from companion_events where user_id = ? and spoke and at > now() - interval '1 hour'").param(u).query(Long.class).single();
        if (lastHour >= HOURLY_CAP.getOrDefault(proact, 3)) { out.put("reason", "hourly_cap"); return out; }
        // gentle: only the natural-break lines that help (never mid-question praise)
        if ("gentle".equals(proact) && (kind.equals("answer_correct") || kind.equals("hint_used") || kind.equals("topic_opened"))) { out.put("reason", "gentle_skips_this"); return out; }
        String st = style(u); String name = jdbc.sql("select display_name from users where id = ?").param(u).query(String.class).optional().orElse("there").split(" ")[0];
        String text = templated(kind, st, name); boolean ai = false;
        if ("active".equals(proact) && Boolean.TRUE.equals(p.get("sees_context")) && b.get("context") instanceof Map<?, ?> cm && !ExperienceController.safeMode(jdbc, u) && Guardian.of(jdbc, u).aiAllowed()) {
            long aiToday = jdbc.sql("select count(*) from companion_events where user_id = ? and ai and at > now() - interval '1 hour'").param(u).query(Long.class).single();
            if (aiToday < 3) try {
                @SuppressWarnings("unchecked") Map<String, Object> cx = new LinkedHashMap<>((Map<String, Object>) cm); cx.put("recent_events", List.of(kind));
                StringBuilder sys = new StringBuilder(String.format(BASE, p.get("name"), "kind", "a friendly study companion"));
                sys.append(CompanionContext.block(jdbc, u, false, cx)).append(CompanionContext.VOICE_STYLE).append("\nThey did not ask you anything: say ONE short, genuinely useful sentence about what just happened, then ask one small question. Never guilt them, never ask them to stay or come back, never say you missed them.");
                var r = gateway.complete(u, ws, "companion", "proactive", List.of(new LlmClient.Msg("system", sys.toString()), new LlmClient.Msg("user", "(the app reports: the user " + CompanionContext.EVENTS.get(kind) + ")")), 80, 0.6, false);
                { String a = r.text() == null ? "" : r.text().trim(); if (!a.isEmpty() && a.length() < 400) { text = a; ai = true; } }
            } catch (Exception e) { /* AI off, unavailable or limited: keep the templated line */ }
        }
        jdbc.sql("insert into companion_events(user_id, kind, spoke, ai) values (?,?,?,?)").param(u).param(kind).param(true).param(ai).update();
        out.put("speak", true); out.put("text", text); out.put("ai", ai); out.put("companion", p.get("name")); out.put("reason", "ok"); return out;
    }
}
