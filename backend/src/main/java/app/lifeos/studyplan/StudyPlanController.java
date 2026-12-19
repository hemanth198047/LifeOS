package app.lifeos.studyplan;

import app.lifeos.common.ApiException;
import app.lifeos.common.UserZone;
import app.lifeos.curriculum.Mastery;
import app.lifeos.experience.ExperienceController;
import app.lifeos.studyplan.StudyPlanner.*;
import java.sql.Date;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** ALIVE A6: study plans over a curriculum (tomorrow to multi-year), scenarios, edits, and re-planning with approval and versions. */
@RestController
@RequestMapping("/api/v1/me/study-plans")
public class StudyPlanController {
    static final Map<String, Integer> HORIZON_DAYS = Map.ofEntries(Map.entry("tomorrow", 1), Map.entry("three_days", 3), Map.entry("week", 7), Map.entry("two_weeks", 14), Map.entry("month", 30), Map.entry("quarter", 91), Map.entry("half_year", 182), Map.entry("year", 365), Map.entry("multi_year", 730));
    static final Set<String> REASONS = Set.of("missed", "lighter", "unavailable", "exam_moved", "early_mastery", "extra_revision", "more_time");
    private final JdbcClient jdbc; private final UserZone zones;
    public StudyPlanController(JdbcClient jdbc, UserZone zones) { this.jdbc = jdbc; this.zones = zones; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }
    private static int intOf(Object o, String f) { try { return Integer.parseInt(String.valueOf(o)); } catch (NumberFormatException e) { throw bad(f + " must be a whole number"); } }
    private static LocalDate date(Object o, String f) { try { return LocalDate.parse(String.valueOf(o)); } catch (Exception e) { throw bad(f + " must be a date like 2027-03-01"); } }

    @GetMapping("/scenarios") public List<Map<String, Object>> scenarios() {
        return List.of(Map.of("id", "comfortable", "label", "Comfortable", "blurb", "Light and steady. About half of your study time is planned, leaving room for life.", "factor", 0.5),
            Map.of("id", "balanced", "label", "Balanced", "blurb", "A sensible mix of new learning and revision. Good default.", "factor", 0.7),
            Map.of("id", "intensive", "label", "Intensive but sustainable", "blurb", "Uses most of your time but never all of it, and keeps your rest days.", "factor", 0.9),
            Map.of("id", "exam", "label", "Exam preparation", "blurb", "Learn early, then revise weakest topics first and add mock tests before the exam date.", "factor", 0.85),
            Map.of("id", "recovery", "label", "Recovery after missed work", "blurb", "Gentler pace while catching up on what matters most.", "factor", 0.6),
            Map.of("id", "custom", "label", "Your own pace", "blurb", "Pick the share of your time to plan (20% to 90%).", "factor", 0.7));
    }

    // ---------- helpers ----------
    private Map<String, Object> plan(UUID u, UUID id) { var r = jdbc.sql("select * from study_plans where id = ? and user_id = ?").param(id).param(u).query().listOfRows(); if (r.isEmpty()) throw nf(); return r.get(0); }
    private static List<Integer> ints(Object arr) { try { return Arrays.stream((Object[]) ((java.sql.Array) arr).getArray()).map(o -> ((Number) o).intValue()).toList(); } catch (Exception e) { return List.of(); } }
    private static Set<LocalDate> dates(Object arr) { if (arr instanceof Collection<?> c) return c.stream().map(o -> ((Date) o).toLocalDate()).collect(Collectors.toCollection(TreeSet::new)); try { return Arrays.stream((Object[]) ((java.sql.Array) arr).getArray()).map(o -> ((Date) o).toLocalDate()).collect(Collectors.toCollection(TreeSet::new)); } catch (Exception e) { return new TreeSet<>(); } }
    private static int[] capByDow(int wk, int we, Collection<Integer> rest) { int[] c = new int[7]; for (int i = 0; i < 7; i++) c[i] = rest.contains(i + 1) ? 0 : (i < 5 ? wk : we); return c; }

    private List<Topic> topics(UUID u, UUID curriculum, Set<UUID> learned) {
        var nodes = jdbc.sql("select n.id, n.title, n.est_minutes, coalesce(m.mastery,0) mastery, m.last_practiced from curriculum_nodes n left join skill_mastery m on m.node_id = n.id and m.user_id = ? where n.curriculum_id = ? and n.kind in ('topic','subtopic','objective') order by n.position, n.title").param(u).param(curriculum).query().listOfRows();
        Map<UUID, List<UUID>> pre = new HashMap<>(); for (var e : jdbc.sql("select e.node_id, e.prereq_id from curriculum_edges e join curriculum_nodes n on n.id = e.node_id where n.curriculum_id = ?").param(curriculum).query().listOfRows()) pre.computeIfAbsent((UUID) e.get("node_id"), k -> new ArrayList<>()).add((UUID) e.get("prereq_id"));
        Instant now = Instant.now(); List<Topic> out = new ArrayList<>();
        for (var n : nodes) { Object lp = n.get("last_practiced"); double days = lp instanceof java.sql.Timestamp ts ? ChronoUnit.DAYS.between(ts.toInstant(), now) : 0; double eff = Mastery.effective(((Number) n.get("mastery")).doubleValue(), days);
            out.add(new Topic((UUID) n.get("id"), String.valueOf(n.get("title")), n.get("est_minutes") == null ? 30 : ((Number) n.get("est_minutes")).intValue(), eff, learned.contains(n.get("id")), pre.getOrDefault(n.get("id"), List.of()))); }
        return out;
    }
    private Result generate(UUID u, Map<String, Object> p, LocalDate from, Set<UUID> learned) {
        boolean minor = ExperienceController.safeMode(jdbc, u); int wk = ((Number) p.get("weekday_minutes")).intValue(), we = ((Number) p.get("weekend_minutes")).intValue();
        LocalDate exam = p.get("exam_date") == null ? null : ((Date) p.get("exam_date")).toLocalDate(); LocalDate start = ((Date) p.get("start_date")).toLocalDate(), end = ((Date) p.get("end_date")).toLocalDate(); if (from.isAfter(start)) start = from;
        if (start.isAfter(end)) return new Result(List.of(), 1.0, List.of(), 0, 0, 0, 0, 0);
        var tp = topics(u, (UUID) p.get("curriculum_id"), learned);
        return StudyPlanner.plan(tp, new Params(start, end, exam, capByDow(wk, we, ints(p.get("rest_days"))), dates(p.get("blocked_dates")), ((Number) p.get("factor")).doubleValue(), minor ? 30 : 45, Boolean.TRUE.equals(p.get("extra_revision"))));
    }
    private void insertItems(UUID plan, List<Item> items) { for (var i : items) jdbc.sql("insert into study_plan_items(plan_id, node_id, item_date, minutes, kind) values (?,?,?,?,?)").param(plan).param(i.node()).param(Date.valueOf(i.date())).param(i.minutes()).param(i.kind()).update(); }
    private Map<String, Object> summary(Map<String, Object> p, Result r) {
        Map<String, Object> m = new LinkedHashMap<>(); for (String k : List.of("id", "title", "scenario", "horizon", "start_date", "end_date", "exam_date", "weekday_minutes", "weekend_minutes", "factor", "extra_revision", "version", "status", "curriculum_id")) m.put(k, p.get(k)); m.put("rest_days", ints(p.get("rest_days"))); m.put("blocked_dates", dates(p.get("blocked_dates")).stream().map(LocalDate::toString).toList());
        if (r != null) { m.put("coverage", r.coverage()); m.put("unscheduled_topics", r.unscheduled()); m.put("dropped_revisions", r.droppedRevisions()); if (r.coverage() < 1.0) m.put("warning", "This pace does not fit every topic before the end date. Raise daily minutes, move the end date, or pick a roadmap with fewer topics. Nothing was squeezed in."); }
        return m;
    }

    // ---------- create / read ----------
    @PostMapping @Transactional public Map<String, Object> create(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); boolean minor = ExperienceController.safeMode(jdbc, u); ZoneId z = zones.of(u); LocalDate today = LocalDate.now(z);
        UUID cur; try { cur = UUID.fromString(String.valueOf(b.get("curriculumId"))); } catch (Exception e) { throw bad("curriculumId is required"); }
        var cr = jdbc.sql("select title from curricula where id = ? and (owner_id is null or owner_id = ?)").param(cur).param(u).query().listOfRows(); if (cr.isEmpty()) throw nf();
        String scenario = b.get("scenario") == null ? "balanced" : b.get("scenario").toString(); double factor; if (scenario.equals("custom")) { try { factor = Double.parseDouble(String.valueOf(b.get("customFactor"))); } catch (Exception e) { throw bad("customFactor is required for a custom pace"); } if (factor < 0.2 || factor > 0.9) throw bad("customFactor must be between 0.2 and 0.9"); } else if (StudyPlanner.FACTORS.containsKey(scenario)) factor = StudyPlanner.FACTORS.get(scenario); else throw bad("Unknown scenario");
        if (minor && factor > 0.8) factor = 0.8;
        String horizon = b.get("horizon") == null ? "month" : b.get("horizon").toString(); LocalDate start = b.get("startDate") == null ? today.plusDays(1) : date(b.get("startDate"), "startDate"), end;
        if (horizon.equals("custom")) { if (b.get("endDate") == null) throw bad("endDate is required for a custom range"); end = date(b.get("endDate"), "endDate"); } else if (HORIZON_DAYS.containsKey(horizon)) end = start.plusDays(HORIZON_DAYS.get(horizon) - 1); else throw bad("Unknown horizon");
        if (end.isBefore(start)) throw bad("endDate must not be before startDate"); if (ChronoUnit.DAYS.between(start, end) > 1095) throw bad("A plan can cover at most 3 years");
        LocalDate exam = b.get("examDate") == null || b.get("examDate").toString().isBlank() ? null : date(b.get("examDate"), "examDate"); if (exam != null) { if (!exam.isAfter(start)) throw bad("The exam date must be after the start date"); if (exam.isBefore(end)) end = exam; }
        int wk = b.get("weekdayMinutes") == null ? 90 : intOf(b.get("weekdayMinutes"), "weekdayMinutes"), we = b.get("weekendMinutes") == null ? 120 : intOf(b.get("weekendMinutes"), "weekendMinutes"); int max = minor ? 240 : 480;
        if (wk < 15 || wk > max || we < 0 || we > max) throw bad("Daily minutes must be 15 to " + max + " on weekdays and 0 to " + max + " on weekends");
        List<Integer> rest = new ArrayList<>(); if (b.get("restDays") instanceof List<?> l) for (Object o : l) { int d = intOf(o, "restDays"); if (d < 1 || d > 7) throw bad("restDays are 1 (Monday) to 7 (Sunday)"); if (!rest.contains(d)) rest.add(d); } else rest.add(7);
        if (rest.isEmpty() && minor) throw bad("Keep at least one rest day each week"); if (rest.size() >= 7) throw bad("Leave at least one day for study");
        List<Date> blocked = new ArrayList<>(); if (b.get("blockedDates") instanceof List<?> l) { if (l.size() > 366) throw bad("Too many blocked dates"); for (Object o : l) blocked.add(Date.valueOf(date(o, "blockedDates"))); }
        String title = b.get("title") == null || b.get("title").toString().isBlank() ? cr.get(0).get("title") + " plan" : b.get("title").toString().trim(); if (title.length() > 120) throw bad("Title is too long");
        UUID id = jdbc.sql("insert into study_plans(user_id, curriculum_id, title, scenario, horizon, start_date, end_date, exam_date, weekday_minutes, weekend_minutes, rest_days, blocked_dates, factor) values (?,?,?,?,?,?,?,?,?,?,?::int[],?::date[],?) returning id")
            .param(u).param(cur).param(title).param(scenario).param(horizon).param(Date.valueOf(start)).param(Date.valueOf(end)).param(exam == null ? null : Date.valueOf(exam)).param(wk).param(we).param("{" + rest.stream().map(String::valueOf).collect(Collectors.joining(",")) + "}").param("{" + blocked.stream().map(Date::toString).collect(Collectors.joining(",")) + "}").param((float) factor).query(UUID.class).single();
        var p = plan(u, id); var r = generate(u, p, start, Set.of()); if (r.items().isEmpty() && r.neededLearnMinutes() == 0 && topics(u, cur, Set.of()).isEmpty()) throw bad("That curriculum has no topics to plan yet");
        insertItems(id, r.items()); jdbc.sql("update study_plans set coverage = ? where id = ?").param((float) r.coverage()).param(id).update();
        jdbc.sql("insert into study_plan_versions(plan_id, version, reason, summary) values (?,1,'created',?)").param(id).param("Created with " + r.items().size() + " sessions; covers " + Math.round(r.coverage() * 100) + "% of topics that need learning.").update();
        return summary(plan(u, id), r);
    }

    @GetMapping public List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j) {
        return jdbc.sql("select p.id, p.title, p.scenario, p.horizon, p.start_date, p.end_date, p.exam_date, p.version, p.status, p.coverage, (select count(*) from study_plan_items i where i.plan_id = p.id and i.status = 'done') done, (select count(*) from study_plan_items i where i.plan_id = p.id) total from study_plans p where p.user_id = ? and p.status = 'active' order by p.created_at desc").param(uid(j)).query().listOfRows();
    }

    @GetMapping("/{id}") public Map<String, Object> get(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        UUID u = uid(j); var p = plan(u, id); LocalDate today = LocalDate.now(zones.of(u)), f = from == null ? today : date(from, "from"), t = to == null ? f.plusDays(13) : date(to, "to"); if (ChronoUnit.DAYS.between(f, t) > 93) throw bad("Ask for at most about 3 months at a time");
        var m = summary(p, null); m.put("coverage", p.get("coverage"));
        m.put("items", jdbc.sql("select i.id, i.node_id, n.title, i.item_date, i.minutes, i.kind, i.status from study_plan_items i join curriculum_nodes n on n.id = i.node_id where i.plan_id = ? and i.item_date between ? and ? order by i.item_date, case i.kind when 'learn' then 0 when 'practice' then 1 when 'revise' then 2 else 3 end, n.title").param(id).param(Date.valueOf(f)).param(Date.valueOf(t)).query().listOfRows());
        var weeks = jdbc.sql("select date_trunc('week', i.item_date)::date wk, sum(i.minutes) minutes, count(*) sessions, string_agg(distinct n.title, '|') topics from study_plan_items i join curriculum_nodes n on n.id = i.node_id where i.plan_id = ? and i.item_date > ? group by 1 order by 1 limit 160").param(id).param(Date.valueOf(today.plusDays(13))).query().listOfRows();
        m.put("roadmap", weeks.stream().map(w -> { Map<String, Object> x = new LinkedHashMap<>(); x.put("week_start", w.get("wk")); x.put("minutes", w.get("minutes")); x.put("sessions", w.get("sessions")); x.put("topics", Arrays.stream(String.valueOf(w.get("topics")).split("\\|")).limit(6).toList()); return x; }).toList());
        if (!weeks.isEmpty()) m.put("roadmap_note", "Weeks after the next two are a flexible roadmap, not a promise. They are recalculated whenever you re-plan.");
        var pr = jdbc.sql("select coalesce(sum(minutes) filter (where status = 'done'),0) done, coalesce(sum(minutes),0) total from study_plan_items where plan_id = ?").param(id).query().singleRow(); m.put("progress", pr); return m;
    }

    @GetMapping("/today") public Map<String, Object> today(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); LocalDate t = LocalDate.now(zones.of(u));
        var rows = jdbc.sql("select i.id, i.plan_id, p.title plan, n.title, i.item_date, i.minutes, i.kind, i.status from study_plan_items i join study_plans p on p.id = i.plan_id join curriculum_nodes n on n.id = i.node_id where p.user_id = ? and p.status = 'active' and i.item_date in (?, ?) and i.status in ('planned','done') order by i.item_date, i.kind, n.title").param(u).param(Date.valueOf(t)).param(Date.valueOf(t.plusDays(1))).query().listOfRows();
        return Map.of("today", rows.stream().filter(r -> ((Date) r.get("item_date")).toLocalDate().equals(t)).toList(), "tomorrow", rows.stream().filter(r -> !((Date) r.get("item_date")).toLocalDate().equals(t)).toList());
    }

    @PatchMapping("/items/{item}") public Map<String, Object> editItem(@AuthenticationPrincipal Jwt j, @PathVariable UUID item, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var r = jdbc.sql("select i.id, i.plan_id, i.item_date, p.start_date, p.end_date from study_plan_items i join study_plans p on p.id = i.plan_id where i.id = ? and p.user_id = ?").param(item).param(u).query().listOfRows(); if (r.isEmpty()) throw nf();
        Map<String, Object> out = new LinkedHashMap<>();
        if (b.get("status") != null) { String s = b.get("status").toString(); if (!Set.of("planned", "done", "skipped").contains(s)) throw bad("status must be planned, done or skipped"); jdbc.sql("update study_plan_items set status = ? where id = ?").param(s).param(item).update(); out.put("status", s); }
        if (b.get("date") != null) { LocalDate d = date(b.get("date"), "date"); if (d.isBefore(((Date) r.get(0).get("start_date")).toLocalDate()) || d.isAfter(((Date) r.get(0).get("end_date")).toLocalDate())) throw bad("Pick a day inside the plan"); jdbc.sql("update study_plan_items set item_date = ?, status = case when status = 'missed' then 'planned' else status end where id = ?").param(Date.valueOf(d)).param(item).update(); out.put("date", d.toString());
            var p = plan(u, (UUID) r.get(0).get("plan_id")); int cap = capByDow(((Number) p.get("weekday_minutes")).intValue(), ((Number) p.get("weekend_minutes")).intValue(), ints(p.get("rest_days")))[d.getDayOfWeek().getValue() - 1];
            long load = jdbc.sql("select coalesce(sum(minutes),0) from study_plan_items where plan_id = ? and item_date = ? and status <> 'skipped'").param(p.get("id")).param(Date.valueOf(d)).query(Long.class).single();
            if (load > cap * ((Number) p.get("factor")).doubleValue()) out.put("warning", "That day is now heavier than the plan intended. Your edit is saved; consider moving something else."); }
        if (out.isEmpty()) throw bad("Nothing to change"); return out;
    }

    @DeleteMapping("/{id}") public Map<String, Object> delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { plan(uid(j), id); jdbc.sql("delete from study_plans where id = ?").param(id).update(); return Map.of("deleted", true); }
    @GetMapping("/{id}/versions") public List<Map<String, Object>> versions(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { plan(uid(j), id); return jdbc.sql("select version, reason, summary, created_at from study_plan_versions where plan_id = ? order by version desc").param(id).query().listOfRows(); }

    // ---------- re-planning (spec 40): detect, recalculate, propose, explain, approve, version ----------
    @PostMapping("/{id}/replan") @Transactional public Map<String, Object> replan(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var p = new LinkedHashMap<>(plan(u, id)); String reason = String.valueOf(b.get("reason")); if (!REASONS.contains(reason)) throw bad("reason must be one of " + new TreeSet<>(REASONS));
        LocalDate today = LocalDate.now(zones.of(u)), start = ((Date) p.get("start_date")).toLocalDate(); LocalDate from = today.isAfter(start) ? today : start; List<String> why = new ArrayList<>();
        double factor = ((Number) p.get("factor")).doubleValue(); Set<LocalDate> blocked = dates(p.get("blocked_dates")); LocalDate exam = p.get("exam_date") == null ? null : ((Date) p.get("exam_date")).toLocalDate(); boolean extra = Boolean.TRUE.equals(p.get("extra_revision")); LocalDate end = ((Date) p.get("end_date")).toLocalDate();
        switch (reason) {
            case "missed" -> why.add("Missed sessions are not simply pushed to tomorrow. Everything still to do was re-ordered by what you need most, within your normal daily limit.");
            case "lighter" -> { factor = Math.max(0.3, Math.round(factor * 75) / 100.0); why.add("Daily load reduced to " + Math.round(factor * 100) + "% of your study time. Lower-priority revision may move later or be dropped."); }
            case "more_time" -> { factor = Math.min(0.9, Math.round(factor * 125) / 100.0); why.add("Daily load raised to " + Math.round(factor * 100) + "%, still below your full capacity."); }
            case "unavailable" -> { if (!(b.get("blockedDates") instanceof List<?> l) || l.isEmpty()) throw bad("blockedDates is required"); for (Object o : l) blocked.add(date(o, "blockedDates")); why.add("Those days now have no study time. Sessions on them were spread over the remaining days."); }
            case "exam_moved" -> { if (b.get("examDate") == null) throw bad("examDate is required"); exam = date(b.get("examDate"), "examDate"); if (!exam.isAfter(from)) throw bad("The exam date must be in the future"); if (exam.isBefore(end)) end = exam; why.add("Exam date is now " + exam + ". Learning stops about a week before it, then weakest topics are revised first, with mock tests."); }
            case "early_mastery" -> why.add("Topics you now know well (by practice or your own correction) no longer get learning time, only light revision. This frees time."); 
            default -> { extra = true; why.add("More spaced revision sessions were added for every topic."); }
        }
        p.put("factor", (float) factor); p.put("exam_date", exam == null ? null : Date.valueOf(exam)); p.put("end_date", Date.valueOf(end)); p.put("extra_revision", extra);
        p.put("blocked_dates", blocked.stream().map(Date::valueOf).toList());
        Set<UUID> learned = jdbc.sql("select distinct node_id from study_plan_items where plan_id = ? and kind = 'learn' and status = 'done'").param(id).query(UUID.class).set();
        Result r = generate(u, p, from, learned);
        Set<String> oldKeys = jdbc.sql("select node_id || '|' || kind || '|' || item_date from study_plan_items where plan_id = ? and item_date >= ? and status = 'planned'").param(id).param(Date.valueOf(from)).query(String.class).set();
        Set<String> newKeys = r.items().stream().map(i -> i.node() + "|" + i.kind() + "|" + i.date()).collect(Collectors.toSet());
        int kept = (int) oldKeys.stream().filter(newKeys::contains).count(), removed = oldKeys.size() - kept, added = newKeys.size() - kept;
        long oldMin = jdbc.sql("select coalesce(sum(minutes),0) from study_plan_items where plan_id = ? and item_date >= ? and status = 'planned'").param(id).param(Date.valueOf(from)).query(Long.class).single(), newMin = r.items().stream().mapToLong(Item::minutes).sum();
        Map<String, Object> out = new LinkedHashMap<>(); out.put("reason", reason); out.put("explanation", why); out.put("kept", kept); out.put("removed", removed); out.put("added", added); out.put("minutes_before", oldMin); out.put("minutes_after", newMin); out.put("coverage", r.coverage()); out.put("unscheduled_topics", r.unscheduled()); out.put("max_day_load", r.maxDayLoad());
        out.put("important_dates_kept", exam == null || r.items().stream().noneMatch(i -> i.date().isAfter(((Date) p.get("exam_date")).toLocalDate()))); if (r.coverage() < 1.0) out.put("warning", "Not every topic fits at this pace. Nothing was overloaded to make it fit.");
        boolean apply = Boolean.TRUE.equals(b.get("apply")); out.put("applied", apply); if (!apply) { out.put("note", "This is a proposal. Nothing has changed. Send apply: true to accept it."); return out; }
        jdbc.sql("update study_plan_items set status = 'missed' where plan_id = ? and item_date < ? and status = 'planned'").param(id).param(Date.valueOf(today)).update();
        jdbc.sql("delete from study_plan_items where plan_id = ? and item_date >= ? and status in ('planned','skipped','missed')").param(id).param(Date.valueOf(from)).update(); insertItems(id, r.items());
        int ver = ((Number) p.get("version")).intValue() + 1; jdbc.sql("update study_plans set factor = ?, exam_date = ?, end_date = ?, extra_revision = ?, blocked_dates = ?::date[], version = ?, coverage = ?, updated_at = now() where id = ?").param((float) factor).param(exam == null ? null : Date.valueOf(exam)).param(Date.valueOf(end)).param(extra).param("{" + blocked.stream().map(LocalDate::toString).collect(Collectors.joining(",")) + "}").param(ver).param((float) r.coverage()).param(id).update();
        jdbc.sql("insert into study_plan_versions(plan_id, version, reason, summary) values (?,?,?,?)").param(id).param(ver).param(reason).param(String.join(" ", why) + " (" + added + " added, " + removed + " removed, " + kept + " kept.)").update(); out.put("version", ver); return out;
    }
}
