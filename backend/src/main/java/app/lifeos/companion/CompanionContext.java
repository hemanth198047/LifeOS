package app.lifeos.companion;

import app.lifeos.ai.SafetyPolicy;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Works out, ON THE SERVER, what the user is doing so the companion can talk about it. The client only sends a screen name and an id;
 * every title, score and label comes from the database, scoped to the signed-in user. Nothing the client says about content is trusted.
 */
public final class CompanionContext {
    private CompanionContext() {}
    static final Pattern ID = Pattern.compile("[0-9a-fA-F-]{36}");
    /** Screen ids sent by web and phone, with the words used in the prompt. One list for both apps (docs/ALIVE_COMPANION_PRESENCE.md). */
    public static final Map<String, String> SCREENS = Map.ofEntries(
        Map.entry("today", "the Today screen"), Map.entry("tasks", "the task list"), Map.entry("habits", "habits"), Map.entry("goals", "goals"), Map.entry("notes", "notes"), Map.entry("focus", "a focus session"),
        Map.entry("calendar", "the calendar"), Map.entry("planner", "the day planner"), Map.entry("learning", "learning"), Map.entry("curriculum", "the curriculum and topics"), Map.entry("study_plan", "the study plan"),
        Map.entry("games", "the games menu"), Map.entry("game", "playing a game"), Map.entry("visuals", "the maths pictures"), Map.entry("insights", "insights"), Map.entry("library", "the learning library"),
        Map.entry("rooms", "the study rooms list"), Map.entry("room", "a study room"), Map.entry("guardian", "the guardian settings"), Map.entry("appearance", "appearance settings"), Map.entry("companion", "a chat with the companion"),
        Map.entry("assistant", "the AI assistant"), Map.entry("explain", "an explanation of a topic"), Map.entry("quiz", "a practice question"), Map.entry("other", "somewhere in the app"));
    /** Short event codes the client may report; the server turns them into plain words. */
    public static final Map<String, String> EVENTS = Map.of(
        "game_finished", "just finished a game", "plan_item_done", "just ticked off a study session", "answer_wrong_twice", "has got the same kind of practice question wrong twice",
        "answer_correct", "just answered a practice question correctly", "topic_opened", "just opened a topic", "long_session", "has been studying for a while without a break", "hint_used", "asked for a hint");

    static String clean(boolean minor, String s, int max) { if (s == null) return ""; String t = s.replaceAll("[\\p{Cntrl}]+", " ").trim(); if (t.length() > max) t = t.substring(0, max); return minor ? SafetyPolicy.scrub(t) : t; }
    private static String mastery(Number m, Number attempts) { if (attempts == null || attempts.intValue() == 0) return "not practised yet"; double v = m == null ? 0 : m.doubleValue(); return v >= 0.8 ? "feeling solid" : v >= 0.5 ? "getting there" : "still early"; }

    /** Returns one line describing the entity, or "" when it is missing or not the user's. */
    public static String describe(JdbcClient jdbc, UUID user, boolean minor, String type, String id) {
        if (type == null || id == null || !ID.matcher(id).matches()) return "";
        UUID e = UUID.fromString(id);
        try {
            switch (type) {
                case "node": {   // a topic the user can see (their own curriculum or a built-in one)
                    var r = jdbc.sql("select n.title, n.description, c.title as cur, m.mastery, m.attempts from curriculum_nodes n join curricula c on c.id = n.curriculum_id left join skill_mastery m on m.node_id = n.id and m.user_id = ? where n.id = ? and (c.owner_id = ? or c.owner_id is null)").param(user).param(e).param(user).query().listOfRows();
                    if (r.isEmpty()) return ""; var x = r.get(0);
                    return "Topic: " + clean(minor, String.valueOf(x.get("title")), 120) + " (from " + clean(minor, String.valueOf(x.get("cur")), 80) + "), " + mastery((Number) x.get("mastery"), (Number) x.get("attempts")) + ".";
                }
                case "curriculum": {
                    var r = jdbc.sql("select title from curricula where id = ? and (owner_id = ? or owner_id is null)").param(e).param(user).query(String.class).optional();
                    return r.map(t -> "Curriculum: " + clean(minor, t, 120) + ".").orElse("");
                }
                case "plan": {
                    var r = jdbc.sql("select p.title, (select count(*) from study_plan_items i where i.plan_id = p.id and i.item_date = current_date and i.status = 'done') done, (select count(*) from study_plan_items i where i.plan_id = p.id and i.item_date = current_date) total from study_plans p where p.id = ? and p.user_id = ?").param(e).param(user).query().listOfRows();
                    if (r.isEmpty()) return ""; var x = r.get(0); return "Study plan: " + clean(minor, String.valueOf(x.get("title")), 120) + "; today " + x.get("done") + " of " + x.get("total") + " sessions done.";
                }
                case "plan_item": {
                    var r = jdbc.sql("select n.title, i.kind, i.minutes, i.status from study_plan_items i join study_plans p on p.id = i.plan_id join curriculum_nodes n on n.id = i.node_id where i.id = ? and p.user_id = ?").param(e).param(user).query().listOfRows();
                    if (r.isEmpty()) return ""; var x = r.get(0); return "Study session: " + x.get("kind") + " " + clean(minor, String.valueOf(x.get("title")), 120) + ", " + x.get("minutes") + " minutes, " + x.get("status") + ".";
                }
                case "game": {
                    var r = jdbc.sql("select game, level, finished_at is not null as fin, score, stars from game_sessions where id = ? and user_id = ?").param(e).param(user).query().listOfRows();
                    if (r.isEmpty()) return ""; var x = r.get(0); boolean fin = Boolean.TRUE.equals(x.get("fin"));
                    return "Game: " + x.get("game") + ", level " + x.get("level") + (fin ? ", finished with " + x.get("stars") + " of 3 stars." : ", in progress.");
                }
                case "library_item": {
                    var r = jdbc.sql("select title, resource_type, status from library_items where id = ? and user_id = ?").param(e).param(user).query().listOfRows();
                    if (r.isEmpty()) return ""; var x = r.get(0); return "Library item: " + clean(minor, String.valueOf(x.get("title")), 120) + " (" + x.get("resource_type") + ", " + String.valueOf(x.get("status")).replace('_', ' ') + ").";
                }
                case "room": {   // member of the room only; never reads other people's chat
                    var r = jdbc.sql("select r.name, r.topic, r.objective from study_rooms r join room_members m on m.room_id = r.id where r.id = ? and m.user_id = ? and m.status in ('active','muted')").param(e).param(user).query().listOfRows();
                    if (r.isEmpty()) return ""; var x = r.get(0); return "Study room: " + clean(minor, String.valueOf(x.get("name")), 80) + (x.get("topic") != null ? ", topic " + clean(minor, String.valueOf(x.get("topic")), 100) : "") + ".";
                }
                default: return "";
            }
        } catch (Exception ex) { return ""; }
    }

    /** The prompt block. `ctx` is the raw client map; only whitelisted keys are read. */
    public static String block(JdbcClient jdbc, UUID user, boolean minor, Map<String, Object> ctx) {
        if (ctx == null) return "";
        String screen = ctx.get("screen") == null ? "other" : ctx.get("screen").toString(); String where = SCREENS.getOrDefault(screen, SCREENS.get("other"));
        StringBuilder b = new StringBuilder("\nWhat the user is doing right now (from the app, not from the user's words): they are on ").append(where).append(".");
        String ent = describe(jdbc, user, minor, ctx.get("entity_type") == null ? null : ctx.get("entity_type").toString(), ctx.get("entity_id") == null ? null : ctx.get("entity_id").toString());
        if (!ent.isEmpty()) b.append(' ').append(ent);
        if (ctx.get("recent_events") instanceof List<?> l) { List<String> ev = new ArrayList<>(); for (Object o : l) { String w = EVENTS.get(String.valueOf(o)); if (w != null && ev.size() < 3 && !ev.contains(w)) ev.add(w); } if (!ev.isEmpty()) b.append(" Recently the user: ").append(String.join("; then ", ev)).append('.'); }
        b.append("\nUse this naturally, the way a friend sitting next to them would. Do not read it back or announce that you can see it. If it does not help, ignore it.");
        return b.toString();
    }

    /** Voice replies are spoken, so they must sound like talking, not like a document. */
    public static final String VOICE_STYLE = "\nThis reply will be SPOKEN ALOUD in a live conversation. Speak like a real person talking: one to three short sentences, natural contractions, no lists, no markdown, no headings, no emoji, no URLs. "
        + "React to what they just said first, then add one useful thing. Finish by asking ONE short, specific question or offering one small next step, unless they said goodbye. You are still an AI and say so if asked.";
}
