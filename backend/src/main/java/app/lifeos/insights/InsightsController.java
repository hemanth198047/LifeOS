package app.lifeos.insights;

import app.lifeos.ai.SafetyPolicy;
import app.lifeos.common.ApiException;
import app.lifeos.common.UserZone;
import app.lifeos.experience.ExperienceController;
import app.lifeos.workspace.WorkspaceService;
import java.sql.Date;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * ALIVE A8: optional scores from documented formulas (never from a model), tips and calm nudges, resilience support, learning achievements.
 * Nothing here rewards screen time, penalises rest, or uses streak loss. Everything can be turned off.
 */
@RestController
@RequestMapping("/api/v1")
public class InsightsController {
    private final JdbcClient jdbc; private final UserZone zones; private final WorkspaceService workspaces;
    public InsightsController(JdbcClient jdbc, UserZone zones, WorkspaceService workspaces) { this.jdbc = jdbc; this.zones = zones; this.workspaces = workspaces; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }

    // ---------- preferences ----------
    private Map<String, Object> prefs(UUID u) {
        jdbc.sql("insert into scale_prefs(user_id, mode) values (?, ?) on conflict do nothing").param(u).param(ExperienceController.safeMode(jdbc, u) ? "descriptive" : "numeric").update();
        var p = new LinkedHashMap<>(jdbc.sql("select mode, tips_frequency, tip_categories, nudges_enabled from scale_prefs where user_id = ?").param(u).query().singleRow());
        try { p.put("tip_categories", Arrays.asList((String[]) ((java.sql.Array) p.get("tip_categories")).getArray())); } catch (Exception e) { p.put("tip_categories", List.of()); } p.put("all_categories", Tips.CATEGORIES); return p;
    }
    @GetMapping("/me/scales") public Map<String, Object> getPrefs(@AuthenticationPrincipal Jwt j) { return prefs(uid(j)); }
    @PutMapping("/me/scales") public Map<String, Object> putPrefs(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); boolean minor = ExperienceController.safeMode(jdbc, u); prefs(u);
        if (b.get("mode") != null) { String m = b.get("mode").toString(); if (!Set.of("numeric", "descriptive", "off").contains(m)) throw bad("mode must be numeric, descriptive or off"); if (minor && m.equals("numeric")) throw new ApiException(HttpStatus.FORBIDDEN, "For children, Livoriyo shows progress in words rather than scores."); jdbc.sql("update scale_prefs set mode = ?, updated_at = now() where user_id = ?").param(m).param(u).update(); }
        if (b.get("tips_frequency") != null) { String f = b.get("tips_frequency").toString(); if (!Set.of("off", "low", "normal").contains(f)) throw bad("tips_frequency must be off, low or normal"); jdbc.sql("update scale_prefs set tips_frequency = ?, updated_at = now() where user_id = ?").param(f).param(u).update(); }
        if (b.get("nudges_enabled") != null) jdbc.sql("update scale_prefs set nudges_enabled = ?, updated_at = now() where user_id = ?").param(Boolean.TRUE.equals(b.get("nudges_enabled"))).param(u).update();
        if (b.get("tip_categories") instanceof List<?> l) { List<String> c = l.stream().map(String::valueOf).toList(); if (!Tips.CATEGORIES.containsAll(c)) throw bad("Unknown tip category"); jdbc.sql("update scale_prefs set tip_categories = ?::text[], updated_at = now() where user_id = ?").param("{" + String.join(",", c) + "}").param(u).update(); }
        return prefs(u);
    }
    @GetMapping("/me/scales/exceptions") public List<Map<String, Object>> exceptions(@AuthenticationPrincipal Jwt j) { return jdbc.sql("select id, exc_date, reason from scale_exceptions where user_id = ? order by exc_date desc limit 100").param(uid(j)).query().listOfRows(); }
    @PostMapping("/me/scales/exceptions") public Map<String, Object> addException(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        LocalDate d; try { d = LocalDate.parse(String.valueOf(b.get("date"))); } catch (Exception e) { throw bad("date must look like 2027-03-01"); } String r = b.get("reason") == null ? "rest" : b.get("reason").toString(); if (!Set.of("rest", "illness", "family", "travel", "other").contains(r)) throw bad("Unknown reason");
        jdbc.sql("insert into scale_exceptions(user_id, exc_date, reason) values (?,?,?) on conflict (user_id, exc_date) do update set reason = excluded.reason").param(uid(j)).param(Date.valueOf(d)).param(r).update(); return Map.of("ok", true);
    }
    @DeleteMapping("/me/scales/exceptions/{id}") public Map<String, Object> delException(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { if (jdbc.sql("delete from scale_exceptions where id = ? and user_id = ?").param(id).param(uid(j)).update() == 0) throw nf(); return Map.of("deleted", true); }

    // ---------- scores ----------
    private record Dim(Integer score, String formula, Map<String, Object> in) {}
    private long cnt(String sql, Map<String, Object> p) { var s = jdbc.sql(sql); for (var e : p.entrySet()) s = s.param(e.getKey(), e.getValue()); return s.query(Long.class).single(); }

    private Map<String, Dim> compute(UUID u, UUID ws, LocalDate from, LocalDate to, String z, boolean minor, LocalDate prevFrom, LocalDate prevTo) {
        Map<String, Object> p = new HashMap<>(Map.of("u", u, "ws", ws, "z", z, "f", Date.valueOf(from), "t", Date.valueOf(to)));
        var dates = jdbc.sql("""
            select distinct d from (
              select (t.completed_at at time zone :z)::date d from tasks t where t.workspace_id = :ws and t.completed_at is not null and t.deleted_at is null and t.created_by = :u
              union all select l.log_date from habit_logs l join habits h on h.id = l.habit_id where h.user_id = :u and h.workspace_id = :ws
              union all select (f.started_at at time zone :z)::date from focus_sessions f where f.user_id = :u and f.workspace_id = :ws and f.status = 'completed'
              union all select entry_date from journal_entries where user_id = :u and workspace_id = :ws
              union all select (a.created_at at time zone :z)::date from attempts a where a.user_id = :u
              union all select i.item_date from study_plan_items i join study_plans sp on sp.id = i.plan_id where sp.user_id = :u and i.status = 'done'
              union all select (g.finished_at at time zone :z)::date from game_sessions g where g.user_id = :u and g.finished_at is not null) x
            where d between :f and :t""").param("u", u).param("ws", ws).param("z", z).param("f", Date.valueOf(from)).param("t", Date.valueOf(to)).query(Date.class).list().stream().map(Date::toLocalDate).collect(Collectors.toSet());
        Set<LocalDate> exc = jdbc.sql("select exc_date from scale_exceptions where user_id = ? and exc_date between ? and ?").param(u).param(Date.valueOf(from)).param(Date.valueOf(to)).query(Date.class).list().stream().map(Date::toLocalDate).collect(Collectors.toSet());
        int days = (int) ChronoUnit.DAYS.between(from, to) + 1, eligible = days - exc.size(); int active = (int) dates.stream().filter(d -> !exc.contains(d)).count();
        var fs = jdbc.sql("select count(*) filter (where status = 'completed') done, count(*) filter (where status in ('completed','abandoned')) total, coalesce(sum(planned_minutes) filter (where status in ('completed','abandoned')),0) planned, coalesce(sum(least(extract(epoch from (ended_at - started_at)) / 60, coalesce(planned_minutes, 1000000))) filter (where status = 'completed'),0)::bigint mins, coalesce(sum(interruptions),0) intr from focus_sessions where user_id = :u and workspace_id = :ws and (started_at at time zone :z)::date between :f and :t").param("u", u).param("ws", ws).param("z", z).param("f", Date.valueOf(from)).param("t", Date.valueOf(to)).query().singleRow();
        int sdone = ((Number) fs.get("done")).intValue(), stotal = ((Number) fs.get("total")).intValue(); long planned = ((Number) fs.get("planned")).longValue(), mins = ((Number) fs.get("mins")).longValue(); int intr = ((Number) fs.get("intr")).intValue();
        var pt = jdbc.sql("select count(*) due, count(*) filter (where completed_at is not null) done, count(*) filter (where completed_at is not null and (completed_at at time zone :z)::date <= due_date) ontime from tasks where workspace_id = :ws and deleted_at is null and priority >= 3 and due_date between :f and :t and status <> 'cancelled'").param("ws", ws).param("z", z).param("f", Date.valueOf(from)).param("t", Date.valueOf(to)).query().singleRow();
        var at = jdbc.sql("select count(*) filter (where correct) c, count(*) n, count(distinct node_id) topics from attempts where user_id = :u and (created_at at time zone :z)::date between :f and :t").param("u", u).param("z", z).param("f", Date.valueOf(from)).param("t", Date.valueOf(to)).query().singleRow();
        var pat = jdbc.sql("select count(*) filter (where correct) c, count(*) n from attempts where user_id = :u and (created_at at time zone :z)::date between :f and :t").param("u", u).param("z", z).param("f", Date.valueOf(prevFrom)).param("t", Date.valueOf(prevTo)).query().singleRow();
        LocalDate today = LocalDate.now(ZoneId.of(z)); LocalDate pe = to.isAfter(today) ? today : to;
        var pl = jdbc.sql("select count(*) filter (where i.status <> 'skipped') due, count(*) filter (where i.status = 'done') done from study_plan_items i join study_plans sp on sp.id = i.plan_id where sp.user_id = :u and i.item_date between :f and :t").param("u", u).param("f", Date.valueOf(from)).param("t", Date.valueOf(pe)).query().singleRow();
        var td = jdbc.sql("select count(*) due, count(*) filter (where completed_at is not null and (completed_at at time zone :z)::date <= due_date) ontime from tasks where workspace_id = :ws and deleted_at is null and due_date between :f and :t and status <> 'cancelled'").param("ws", ws).param("z", z).param("f", Date.valueOf(from)).param("t", Date.valueOf(pe)).query().singleRow();
        var dn = jdbc.sql("select count(*) done, count(*) filter (where exists (select 1 from entity_links l where l.workspace_id = :ws and ((l.from_type = 'task' and l.from_id = t.id and l.to_type in ('goal','project')) or (l.to_type = 'task' and l.to_id = t.id and l.from_type in ('goal','project'))))) linked from tasks t where t.workspace_id = :ws and t.deleted_at is null and t.completed_at is not null and (t.completed_at at time zone :z)::date between :f and :t").param("ws", ws).param("z", z).param("f", Date.valueOf(from)).param("t", Date.valueOf(to)).query().singleRow();
        int cap = minor ? 180 : 360; var daily = jdbc.sql("select (started_at at time zone :z)::date d, sum(extract(epoch from (ended_at - started_at)) / 60) m from focus_sessions where user_id = :u and workspace_id = :ws and status = 'completed' and (started_at at time zone :z)::date between :f and :t group by 1").param("u", u).param("ws", ws).param("z", z).param("f", Date.valueOf(from)).param("t", Date.valueOf(to)).query().listOfRows();
        int overload = (int) daily.stream().filter(r -> ((Number) r.get("m")).doubleValue() > cap).count(); int weeks = 0, weeksRest = 0;
        for (LocalDate w = from; !w.isAfter(to); w = w.plusDays(7)) { weeks++; boolean rest = false; for (int k = 0; k < 7 && !w.plusDays(k).isAfter(to); k++) { LocalDate d = w.plusDays(k); if (exc.contains(d) || !dates.contains(d)) rest = true; } if (rest) weeksRest++; }
        Map<String, Dim> out = new LinkedHashMap<>();
        out.put("effort", new Dim(Scales.effort(active, eligible, sdone, stotal), Scales.F_EFFORT, Map.of("active_days", active, "available_days", eligible, "focus_sessions_completed", sdone, "focus_sessions_started", stotal)));
        out.put("smart", new Dim(Scales.smart(n(pt, "due"), n(pt, "done"), n(pt, "ontime")), Scales.F_SMART, Map.of("priority_tasks_due", n(pt, "due"), "finished", n(pt, "done"), "finished_on_time", n(pt, "ontime"))));
        out.put("focus", new Dim(Scales.focus(mins, planned, stotal, intr), Scales.F_FOCUS, Map.of("completed_minutes", mins, "planned_minutes", planned, "sessions", stotal, "interruptions", intr)));
        out.put("learning", new Dim(Scales.learning(n(at, "n"), n(at, "c"), n(at, "topics"), n(pat, "n"), n(pat, "c")), Scales.F_LEARNING, Map.of("answers", n(at, "n"), "correct", n(at, "c"), "topics_practised", n(at, "topics"))));
        out.put("planning", new Dim(Scales.planning(n(pl, "due"), n(pl, "done"), n(td, "due"), n(td, "ontime")), Scales.F_PLANNING, Map.of("plan_sessions_due", n(pl, "due"), "plan_sessions_done", n(pl, "done"), "tasks_due", n(td, "due"), "tasks_on_time", n(td, "ontime"))));
        out.put("alignment", new Dim(Scales.alignment(n(dn, "done"), n(dn, "linked")), Scales.F_ALIGN, Map.of("tasks_finished", n(dn, "done"), "linked_to_goal_or_project", n(dn, "linked"))));
        out.put("balance", new Dim(Scales.balance(eligible, overload, weeks, weeksRest, active), Scales.F_BALANCE, Map.of("days", eligible, "heavy_focus_days", overload, "weeks", weeks, "weeks_with_a_rest_day", weeksRest)));
        return out;
    }
    private static int n(Map<String, Object> r, String k) { return ((Number) r.get(k)).intValue(); }
    private static final Map<String, String> LABEL = Map.of("effort", "Effort and consistency", "smart", "Smart work", "focus", "Focus", "learning", "Learning progress", "planning", "Planning reliability", "alignment", "Goal alignment", "balance", "Sustainable balance");

    @GetMapping("/workspaces/{ws}/scores") public Map<String, Object> scores(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "week") String period) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); var pr = prefs(u); String mode = String.valueOf(pr.get("mode")); boolean minor = ExperienceController.safeMode(jdbc, u); if (minor && mode.equals("numeric")) mode = "descriptive";
        if (mode.equals("off")) return Map.of("mode", "off", "note", "Scores are switched off. You can turn them on in Insights settings.");
        int len = switch (period) { case "today" -> 1; case "week" -> 7; case "month" -> 30; default -> throw bad("period must be today, week or month"); };
        ZoneId zone = zones.of(u); LocalDate to = LocalDate.now(zone), from = to.minusDays(len - 1), pt = from.minusDays(1), pf = pt.minusDays(len - 1);
        var cur = compute(u, ws, from, to, zone.getId(), minor, pf, pt); var prev = compute(u, ws, pf, pt, zone.getId(), minor, pf.minusDays(len), pf.minusDays(1));
        List<Map<String, Object>> dims = new ArrayList<>();
        for (var e : cur.entrySet()) { Dim d = e.getValue(), pd = prev.get(e.getKey()); Map<String, Object> m = new LinkedHashMap<>(); m.put("id", e.getKey()); m.put("label", LABEL.get(e.getKey())); m.put("status", d.score() == null ? "insufficient_data" : "ok");
            if (mode.equals("numeric")) { m.put("score", d.score()); m.put("previous", pd.score()); m.put("change", d.score() != null && pd.score() != null ? d.score() - pd.score() : null); }
            m.put("summary", Scales.words(d.score())); m.put("formula", d.formula()); m.put("inputs", d.in()); m.put("previous_inputs", pd.in()); m.put("why", why(e.getKey(), d, pd)); dims.add(m); }
        Map<String, Object> out = new LinkedHashMap<>(); out.put("mode", mode); out.put("period", period); out.put("from", from.toString()); out.put("to", to.toString()); out.put("dimensions", dims);
        out.put("note", "Scores come from the formulas shown, using only what you recorded in Livoriyo. They are not a measure of intelligence, character or worth, and a missing score means there was not enough information, not that nothing happened.");
        return out;
    }
    private static String why(String id, Dim d, Dim p) {
        if (d.score() == null) return "Not enough recorded activity in this period to say anything fair yet.";
        StringBuilder sb = new StringBuilder(); for (var e : d.in().entrySet()) { Object before = p.in().get(e.getKey()); sb.append(e.getKey().replace('_', ' ')).append(": ").append(e.getValue()); if (before != null && !before.equals(e.getValue())) sb.append(" (was ").append(before).append(")"); sb.append("; "); }
        return sb.toString().replaceAll("; $", ".");
    }

    // ---------- tips and nudges ----------
    private boolean quiet(UUID u, ZoneId z) {
        var r = jdbc.sql("select quiet_start::text qs, quiet_end::text qe from companion_profiles where user_id = ?").param(u).query().listOfRows(); LocalTime s = LocalTime.parse(r.isEmpty() ? "21:00" : r.get(0).get("qs").toString().substring(0, 5)), e = LocalTime.parse(r.isEmpty() ? "07:00" : r.get(0).get("qe").toString().substring(0, 5)), now = LocalTime.now(z);
        return s.isAfter(e) ? (!now.isBefore(s) || now.isBefore(e)) : (!now.isBefore(s) && now.isBefore(e));
    }
    private Set<String> context(UUID u, UUID ws, ZoneId z) {
        Set<String> c = new HashSet<>(); LocalDate today = LocalDate.now(z); String zid = z.getId();
        long focus = jdbc.sql("select coalesce(sum(extract(epoch from (coalesce(ended_at, now()) - started_at)) / 60),0)::bigint from focus_sessions where user_id = ? and workspace_id = ? and (started_at at time zone ?)::date = ?").param(u).param(ws).param(zid).param(Date.valueOf(today)).query(Long.class).single(); if (focus >= 90) c.add("long_session");
        if (jdbc.sql("select count(*) from study_plan_items i join study_plans p on p.id = i.plan_id where p.user_id = ? and p.status = 'active' and i.status in ('missed') and i.item_date >= ?").param(u).param(Date.valueOf(today.minusDays(3))).query(Long.class).single() > 0) c.add("missed");
        if (jdbc.sql("select count(*) from study_plans where user_id = ? and status = 'active' and exam_date between ? and ?").param(u).param(Date.valueOf(today)).param(Date.valueOf(today.plusDays(14))).query(Long.class).single() > 0) c.add("exam_near");
        if (LocalTime.now(z).getHour() >= 18) c.add("evening");
        if (jdbc.sql("select count(*) from attempts where user_id = ? and not correct and (created_at at time zone ?)::date = ?").param(u).param(zid).param(Date.valueOf(today)).query(Long.class).single() > 0) c.add("mistakes");
        if (jdbc.sql("select count(*) from skill_mastery where user_id = ? and attempts >= 3 and mastery < 0.35").param(u).query(Long.class).single() > 0) c.add("low_mastery");
        return c;
    }
    @GetMapping("/workspaces/{ws}/tips") public Map<String, Object> tips(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); var pr = prefs(u); ZoneId z = zones.of(u); String f = String.valueOf(pr.get("tips_frequency"));
        if (f.equals("off")) return Map.of("tips", List.of(), "note", "Tips are switched off.");
        if (quiet(u, z)) return Map.of("tips", List.of(), "note", "Quiet hours. Tips will be back later.");
        @SuppressWarnings("unchecked") var cats = new HashSet<>((List<String>) pr.get("tip_categories")); var ctx = context(u, ws, z);
        var picked = Tips.pick(ctx, cats, f.equals("low") ? 1 : 2, LocalDate.now(z).toEpochDay()); return Map.of("tips", picked.stream().map(t -> Map.of("id", t.id(), "category", t.category(), "text", t.text())).toList(), "note", "Original tips written for Livoriyo. Not advice from any named person.");
    }
    @GetMapping("/workspaces/{ws}/nudges") public Map<String, Object> nudges(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); var pr = prefs(u); ZoneId z = zones.of(u); List<Map<String, Object>> out = new ArrayList<>();
        if (!Boolean.TRUE.equals(pr.get("nudges_enabled")) || quiet(u, z)) return Map.of("nudges", out);
        LocalDate today = LocalDate.now(z);
        var plan = jdbc.sql("select count(*) filter (where i.status = 'planned') left_n, coalesce(sum(i.minutes) filter (where i.status = 'planned'),0) mins, count(*) filter (where i.status = 'planned' and i.kind = 'revise') rev from study_plan_items i join study_plans p on p.id = i.plan_id where p.user_id = ? and p.status = 'active' and i.item_date = ?").param(u).param(Date.valueOf(today)).query().singleRow();
        if (n(plan, "left_n") > 0) out.add(Map.of("kind", "study", "text", "You have " + n(plan, "left_n") + " study session" + (n(plan, "left_n") == 1 ? "" : "s") + " planned today, about " + n(plan, "mins") + " minutes. Do what feels possible; you can re-plan any time.", "path", "/study-plan"));
        if (n(plan, "rev") > 0) out.add(Map.of("kind", "revision", "text", "A short revision session is planned today. Quick recall now helps it stick.", "path", "/study-plan"));
        var ex = jdbc.sql("select title, exam_date from study_plans where user_id = ? and status = 'active' and exam_date between ? and ? order by exam_date limit 1").param(u).param(Date.valueOf(today)).param(Date.valueOf(today.plusDays(14))).query().listOfRows();
        if (!ex.isEmpty()) { long dd = ChronoUnit.DAYS.between(today, ((Date) ex.get(0).get("exam_date")).toLocalDate()); out.add(Map.of("kind", "exam", "text", dd == 0 ? "Your exam is today. You have prepared; a calm start helps." : "Your exam is in " + dd + " day" + (dd == 1 ? "" : "s") + ". Focus on your weakest topics, and keep sleeping well.", "path", "/study-plan")); }
        if (context(u, ws, z).contains("long_session")) out.add(Map.of("kind", "break", "text", "You have been studying for a while. A short break may help you return refreshed.", "path", "/focus"));
        if (today.getDayOfWeek() == DayOfWeek.SUNDAY) out.add(Map.of("kind", "review", "text", "A quick look back at your week can help you plan a gentler next one.", "path", "/reviews"));
        return Map.of("nudges", out.stream().limit(3).toList());
    }

    // ---------- resilience support (deterministic, not therapy) ----------
    record Frame(String ack, List<String> steps, List<String> prompts, String support) {}
    static final Map<String, Frame> FRAMES = Map.of(
        "setback", new Frame("A setback hurts, and it does not say anything bad about you. It tells you where to look next.", List.of("Write one sentence about what happened, without judging yourself.", "Name one thing that was within your control and one that was not.", "Pick the smallest step that would help, and do just that.", "Decide when you will look at it again, for example tomorrow after a rest."), List.of("What did this teach me about how I learn?", "What would I say to a friend in this situation?"), "Talk it over with someone you trust, such as a parent, teacher, or friend."),
        "overwhelmed", new Frame("Feeling overloaded is a sign you are carrying a lot, not that you are failing.", List.of("Write everything on your mind in one list, messy is fine.", "Circle the three things that truly have to happen this week.", "Cross out or postpone anything that can wait. It is allowed.", "Start with ten minutes on the smallest of the three.", "Ask for help with one thing."), List.of("What is the one thing I could drop or delay?", "Who could take some of this off me?"), "If this feeling stays for days, a trusted adult, teacher, or a counsellor can help you sort the load."),
        "low_motivation", new Frame("Some days motivation just is not there. You can still do a tiny piece.", List.of("Set a timer for 5 minutes and begin with the easiest part.", "Change the place or the music, a small change can help.", "Tell someone what you will do, so it feels shared.", "When the timer ends, you may stop. Often you will want to continue."), List.of("When did this feel easier, and what was different?", "What is one reason this matters to me?"), "If low energy lasts for weeks, mention it to a doctor or counsellor. It can have causes that deserve care."),
        "exam_anxiety", new Frame("Nerves before an exam are very common. A little preparation of the mind helps as much as preparation of the topics.", List.of("Practise with a few timed questions so the format feels familiar.", "Slow your breathing: in for 4 counts, out for 6, a few times.", "Plan the exam day: what to carry, how to get there, what to eat.", "Sleep matters more than one more late hour of revision."), List.of("What is the worst realistic outcome, and how would I cope with it?", "What have I already learned that I can count on?"), "If worry feels too big to manage, tell a parent, teacher or school counsellor."),
        "comparison", new Frame("Comparing yourself with others is natural, and it rarely shows the whole picture.", List.of("Write down three things you can do now that you could not do a month ago.", "Choose one skill to improve for yourself, not for anyone else.", "Limit time looking at other people's results this week."), List.of("What am I proud of this month?", "Whose progress inspires me instead of discouraging me?"), "Share how you feel with someone who knows you well."),
        "goal_recovery", new Frame("Missing a goal date does not end the goal. It is information for a better plan.", List.of("Look at what you did finish. Count it.", "Shrink the goal to a version you can finish in one week.", "Set a new, realistic date and one first action.", "Remove one obstacle that got in the way last time, or ask for help with it.", "Use 'Things changed' on your study plan so the plan matches real life."), List.of("What got in the way, honestly?", "What would make the next attempt 10% easier?"), "A teacher, mentor or friend can help you choose what to drop."),
        "other", new Frame("Thank you for naming it. Small, kind steps are enough to begin.", List.of("Describe the situation in two sentences.", "Write what you want to be different.", "List two or three things you could try, however small.", "Choose one and do it today."), List.of("What do I need most right now: rest, help, or a plan?", "Who could I tell?"), "A trusted adult, teacher, counsellor or friend can help you think it through."));
    static final List<String> STRENGTHS = List.of("What is something you kept going with even when it was hard?", "When have you helped someone, and what did that show about you?", "What do other people ask you for help with?", "What did you learn recently that you did not think you could?");

    @PostMapping("/workspaces/{ws}/resilience") public Map<String, Object> resilience(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); String kind = b.get("kind") == null ? "other" : b.get("kind").toString(); if (!FRAMES.containsKey(kind)) throw bad("kind must be one of " + new TreeSet<>(FRAMES.keySet()));
        String text = b.get("situation") == null ? "" : b.get("situation").toString().trim(); if (text.length() > 2000) throw bad("Please keep it under 2000 characters");
        var k = SafetyPolicy.classify(text); if (k != SafetyPolicy.Kind.NONE) return Map.of("crisis", true, "message", SafetyPolicy.crisisReply(k, "friend"));
        Frame f = FRAMES.get(kind); Map<String, Object> out = new LinkedHashMap<>(); out.put("kind", kind); out.put("acknowledgement", f.ack()); out.put("small_steps", f.steps()); out.put("reflection_prompts", f.prompts()); out.put("support", f.support()); out.put("strengths", STRENGTHS);
        out.put("note", "This is general guidance from Livoriyo, not therapy or medical advice, and your AI companion is not a replacement for people who care about you. If you ever feel unsafe or think about hurting yourself, contact a local emergency number or a crisis line right away, or tell a trusted adult.");
        return out;
    }

    // ---------- learning achievements and records ----------
    @GetMapping("/workspaces/{ws}/progress/learning") public Map<String, Object> learning(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); long strong = jdbc.sql("select count(*) from skill_mastery where user_id = ? and mastery >= 0.8 and attempts >= 3").param(u).query(Long.class).single();
        long planDone = jdbc.sql("select count(*) from study_plan_items i join study_plans p on p.id = i.plan_id where p.user_id = ? and i.status = 'done'").param(u).query(Long.class).single();
        long fixed = jdbc.sql("select count(distinct a.node_id) from attempts a where a.user_id = ? and a.correct and exists (select 1 from attempts b where b.user_id = a.user_id and b.node_id = a.node_id and not b.correct and b.created_at < a.created_at)").param(u).query(Long.class).single();
        long stars3 = jdbc.sql("select count(*) from game_sessions where user_id = ? and stars = 3").param(u).query(Long.class).single(); long taught = jdbc.sql("select count(*) from learning_materials where user_id = ? and kind = 'teachback'").param(u).query(Long.class).single();
        long rested = jdbc.sql("select count(*) from scale_exceptions where user_id = ?").param(u).query(Long.class).single();
        List<Map<String, Object>> a = new ArrayList<>(); ach(a, "topic_1", "First topic you understand well", strong, 1); ach(a, "topic_5", "Five topics you understand well", strong, 5); ach(a, "fixed_3", "Turned 3 earlier mistakes into understanding", fixed, 3); ach(a, "plan_10", "Completed 10 planned study sessions", planDone, 10); ach(a, "plan_50", "Completed 50 planned study sessions", planDone, 50); ach(a, "teach_1", "Explained a topic in your own words", taught, 1); ach(a, "game_3star", "3-star puzzle solved", stars3, 1); ach(a, "rest_1", "Took a planned rest day (rest counts too)", rested, 1);
        return Map.of("achievements", a, "note", "These reward understanding, practice and healthy routines. Time spent on screen earns nothing, and nothing is ever lost.");
    }
    private static void ach(List<Map<String, Object>> l, String id, String name, long v, long goal) { l.add(Map.of("id", id, "name", name, "progress", Math.min(v, goal), "goal", goal, "unlocked", v >= goal)); }
}
