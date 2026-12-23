package app.lifeos.health;

import app.lifeos.ai.AiGateway;
import app.lifeos.ai.LlmClient;
import app.lifeos.ai.SafetyPolicy;
import app.lifeos.common.*;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Library, insights, reminders, rewards, CSV, sharing and the opt-in coach. Record lists live in {@link HealthController}. */
@RestController
@RequestMapping("/api/v1/me/health/x")
public class HealthPlusController {
    private final JdbcClient jdbc; private final UserZone zones; private final HealthController core; private final AiGateway gateway; private final FoodLookup food;
    public HealthPlusController(JdbcClient jdbc, UserZone zones, HealthController core, AiGateway gateway, FoodLookup food) { this.jdbc = jdbc; this.zones = zones; this.core = core; this.gateway = gateway; this.food = food; }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static int num(Object o, int otherwise) { return o == null ? otherwise : ((Number) o).intValue(); }

    // ---- workouts ----
    @GetMapping("/exercises") List<ExerciseLibrary.Exercise> exercises(@AuthenticationPrincipal Jwt j) { core.gate(j); return ExerciseLibrary.ALL; }

    @GetMapping("/workout")
    Map<String, Object> workout(@AuthenticationPrincipal Jwt j, @RequestParam(defaultValue = "20") int minutes, @RequestParam(defaultValue = "") String equipment,
            @RequestParam(defaultValue = "true") boolean lowImpact, @RequestParam(required = false) String avoid, @RequestParam(defaultValue = "0") int variant, @RequestParam(defaultValue = "false") boolean gentle) {
        UUID u = core.gate(j); LocalDate today = zones.today(u);
        Integer slept = (Integer) core.day(u, today).get("sleepMinutes"); boolean tired = slept != null && slept < 360;
        int m = Math.max(10, Math.min(minutes, 60)); if (tired) m = Math.min(m, 20);
        Map<String, Object> r = new LinkedHashMap<>(); r.put("minutes", m);
        r.put("why", tired ? "Kept short and gentle because you logged under 6 hours of sleep." : "Built from your time and equipment choices.");
        r.put("exercises", gentle ? ExerciseLibrary.gentle(avoid, Math.floorMod(today.getDayOfYear() + variant, 1000)) : ExerciseLibrary.session(m, Set.of(equipment.split(",")), lowImpact || tired, avoid, Math.floorMod(today.getDayOfYear() + variant, 1000)));
        r.put("note", "General exercise ideas. Stop if something hurts, you feel dizzy or your chest hurts. Ask a clinician first if you have a condition or injury.");
        return r;
    }

    /** Best weight and repetitions per exercise, and weekly training volume. */
    @GetMapping("/fitness")
    Map<String, Object> fitness(@AuthenticationPrincipal Jwt j) {
        UUID u = core.gate(j); Map<String, Object> r = new LinkedHashMap<>();
        r.put("records", Crud.rows(jdbc.sql("select exercise, max(weight_kg) weight_kg, max(reps) reps, max(seconds) seconds, count(distinct log_date) days from health_sets where user_id = ? group by exercise order by exercise").param(u).query().listOfRows()));
        r.put("weeks", Crud.rows(jdbc.sql("select to_char(date_trunc('week', log_date), 'YYYY-MM-DD') week, sum(sets) sets, sum(sets * coalesce(reps,0) * coalesce(weight_kg,0)) volume_kg from health_sets where user_id = ? and log_date >= ? group by 1 order by 1").param(u).param(zones.today(u).minusWeeks(12)).query().listOfRows()));
        return r;
    }

    // ---- food ----
    /** Favourites and recent foods, to log again with one tap. */
    @GetMapping("/foods")
    List<Map<String, Object>> foods(@AuthenticationPrincipal Jwt j) {
        UUID u = core.gate(j);
        return Crud.rows(jdbc.sql("select name, kcal, protein_g, carbs_g, fat_g, fibre_g, favourite from (select distinct on (lower(name)) *, bool_or(favourite) over (partition by lower(name)) fav from health_meals where user_id = ? order by lower(name), created_at desc) x order by fav desc, created_at desc limit 30").param(u).query().listOfRows());
    }
    /** What the planned meals for the next seven days need, one line per ingredient. */
    @GetMapping("/grocery")
    Map<String, Object> grocery(@AuthenticationPrincipal Jwt j) {
        UUID u = core.gate(j); LocalDate today = zones.today(u); Map<String, Integer> items = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (String line : jdbc.sql("select ingredients from health_meal_plan where user_id = ? and plan_date between ? and ? and ingredients is not null").param(u).param(today).param(today.plusDays(6)).query(String.class).list())
            for (String i : line.split("[,\\n]")) if (!i.isBlank()) items.merge(i.strip(), 1, Integer::sum);
        return Map.of("items", items.entrySet().stream().map(e -> Map.of("name", e.getKey(), "meals", e.getValue())).toList());
    }

    @GetMapping("/food-search") List<Map<String, Object>> foodSearch(@AuthenticationPrincipal Jwt j, @RequestParam String q) { core.gate(j); return food.search(q); }
    @GetMapping("/barcode") List<Map<String, Object>> barcode(@AuthenticationPrincipal Jwt j, @RequestParam String code) { core.gate(j); return food.barcode(code); }

    /** How often each symptom was logged in the last 90 days, as typed. Counts only; no interpretation. */
    @GetMapping("/symptom-summary")
    List<Map<String, Object>> symptomSummary(@AuthenticationPrincipal Jwt j) {
        UUID u = core.gate(j);
        return Crud.rows(jdbc.sql("select min(name) as name, count(*) entries, count(distinct log_date) days, round(avg(severity), 1) severity, max(log_date) last_date, string_agg(distinct nullif(trim(triggers), ''), '; ') triggers from health_symptoms where user_id = ? and log_date > ? group by lower(name) order by count(*) desc, 1").param(u).param(zones.today(u).minusDays(90)).query().listOfRows());
    }

    // ---- copy from the phone's Health Connect ----
    /** Daily totals read on the phone. Sending the same day again replaces what was copied before and leaves typed entries alone. */
    @PostMapping("/import")
    @Transactional
    Map<String, Object> importDays(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = core.gate(j); LocalDate today = zones.today(u);
        if (!(b.get("days") instanceof List<?> days) || days.size() > 31) throw bad("Send up to 31 days");
        int n = 0;
        for (Object o : days) {
            if (!(o instanceof Map<?, ?> d)) throw bad("Invalid day");
            LocalDate date; try { date = LocalDate.parse(String.valueOf(d.get("date"))); } catch (Exception e) { throw bad("Invalid date"); }
            if (date.isAfter(today) || date.isBefore(today.minusDays(62))) continue;
            Integer steps = whole(d.get("steps"), 200_000), sleep = whole(d.get("sleepMinutes"), 1440); BigDecimal km = decimal(d.get("distanceKm"), 500), kg = decimal(d.get("weightKg"), 500), bpm = decimal(d.get("restingHeartRate"), 250);
            jdbc.sql("delete from health_activities where user_id = ? and log_date = ? and source = 'health_connect'").param(u).param(date).update();
            if (steps != null && steps > 0) { jdbc.sql("insert into health_activities(user_id, log_date, kind, steps, distance_km, source) values (?,?,?,?,?,'health_connect')").param(u).param(date).param("steps").param(steps).param(km).update(); n++; }
            if (sleep != null && sleep > 0) {
                jdbc.sql("delete from health_sleep where user_id = ? and log_date = ? and source = 'health_connect'").param(u).param(date).update();
                // a typed night wins over a copied one
                if (jdbc.sql("select count(*) from health_sleep where user_id = ? and log_date = ?").param(u).param(date).query(Integer.class).single() == 0) { jdbc.sql("insert into health_sleep(user_id, log_date, minutes, source) values (?,?,?,'health_connect')").param(u).param(date).param(sleep).update(); n++; }
            }
            n += reading(u, date, "weight", kg, "kg", 2) + reading(u, date, "heart_rate", bpm, "bpm", 20);
        }
        return Map.of("saved", n);
    }
    private int reading(UUID u, LocalDate date, String kind, BigDecimal v, String unit, int min) {
        jdbc.sql("delete from health_measurements where user_id = ? and log_date = ? and kind = ? and source = 'health_connect'").param(u).param(date).param(kind).update();
        if (v == null || v.intValue() < min) return 0;
        jdbc.sql("insert into health_measurements(user_id, log_date, kind, value, unit, source) values (?,?,?,?,?,'health_connect')").param(u).param(date).param(kind).param(v).param(unit).update(); return 1;
    }
    private static BigDecimal decimal(Object o, int max) { if (!(o instanceof Number x) || !(x.doubleValue() >= 0) || x.doubleValue() > max) return null; return BigDecimal.valueOf(x.doubleValue()).setScale(2, java.math.RoundingMode.HALF_UP); }
    private static Integer whole(Object o, int max) { BigDecimal d = decimal(o, max); return d == null ? null : d.intValue(); }

    // ---- cycle, labs ----
    @GetMapping("/cycle")
    Map<String, Object> cycle(@AuthenticationPrincipal Jwt j) {
        UUID u = core.gate(j);
        return HealthGuides.cycle(jdbc.sql("select start_date from health_cycles where user_id = ? order by start_date desc limit 8").param(u).query(java.sql.Date.class).list().stream().map(java.sql.Date::toLocalDate).toList());
    }
    /** Latest value per test beside the range the person copied from their own report. */
    @GetMapping("/labs")
    List<Map<String, Object>> labs(@AuthenticationPrincipal Jwt j) {
        UUID u = core.gate(j);
        var rows = Crud.rows(jdbc.sql("select distinct on (lower(test)) test, value, unit, ref_low, ref_high, log_date, (select count(*) from health_labs n where n.user_id = l.user_id and lower(n.test) = lower(l.test)) entries from health_labs l where user_id = ? order by lower(test), log_date desc, created_at desc").param(u).query().listOfRows());
        for (var r : rows) {
            BigDecimal v = (BigDecimal) r.get("value"), lo = (BigDecimal) r.get("refLow"), hi = (BigDecimal) r.get("refHigh");
            r.put("position", lo == null && hi == null ? "no range entered" : lo != null && v.compareTo(lo) < 0 ? "below the range you entered" : hi != null && v.compareTo(hi) > 0 ? "above the range you entered" : "within the range you entered");
        }
        return rows;
    }

    // ---- insights and plan ----
    @GetMapping("/insights")
    Map<String, Object> insights(@AuthenticationPrincipal Jwt j) {
        UUID u = core.gate(j); LocalDate today = zones.today(u); var p = core.profileRow(u);
        double goal = p.get("goalSleepHours") == null ? 8 : ((BigDecimal) p.get("goalSleepHours")).doubleValue();
        List<Map<String, Object>> days = new ArrayList<>(); for (int i = 6; i >= 0; i--) days.add(core.day(u, today.minusDays(i)));
        var sleeps = days.stream().map(d -> (Integer) d.get("sleepMinutes")).filter(Objects::nonNull).toList();
        var actives = days.stream().map(d -> (BigDecimal) d.get("activeMinutes")).filter(Objects::nonNull).toList();
        Double avgSleep = sleeps.size() < 3 ? null : sleeps.stream().mapToInt(Integer::intValue).average().orElse(0);
        Integer overdue = jdbc.sql("select count(*) from tasks t join workspace_members m on m.workspace_id = t.workspace_id and m.user_id = ? where t.due_date < ? and t.status in ('todo','in_progress') and t.deleted_at is null").param(u).param(today).query(Integer.class).single();
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("suggestions", HealthGuides.suggestions((Integer) days.get(6).get("sleepMinutes"), goal, avgSleep, actives.isEmpty() ? null : actives.stream().mapToInt(BigDecimal::intValue).sum(), overdue, (Double) days.get(6).get("mood")));
        r.put("sleepDebtMinutes", sleeps.isEmpty() ? null : Math.max(0, sleeps.stream().mapToInt(s -> (int) Math.round(goal * 60) - s).sum()));
        r.put("sleepNightsLogged", sleeps.size());
        // tasks finished on days after longer and shorter sleep, over 60 days
        var rows = jdbc.sql("with s as (select log_date d, sum(minutes) m from health_sleep where user_id = :u and log_date >= :from and log_date < :today group by 1) select (m >= :goal) enough, count(*) days, avg((select count(*) from tasks t join workspace_members w on w.workspace_id = t.workspace_id and w.user_id = :u where t.completed_at >= s.d and t.completed_at < s.d + 1)) done from s group by 1")
            .param("u", u).param("from", today.minusDays(60)).param("today", today).param("goal", (int) Math.round(goal * 60)).query().listOfRows();
        Map<String, Object> link = null;
        if (rows.size() == 2 && rows.stream().allMatch(x -> ((Number) x.get("days")).intValue() >= 7)) {
            link = new LinkedHashMap<>(); for (var x : rows) { String k = Boolean.TRUE.equals(x.get("enough")) ? "rested" : "short"; link.put(k + "Days", x.get("days")); link.put(k + "Done", Math.round(((BigDecimal) x.get("done")).doubleValue() * 10) / 10.0); }
            link.put("note", "Tasks finished per day after meeting your sleep goal or not. A pattern is not proof that one causes the other.");
        }
        r.put("sleepAndTasks", link);
        return r;
    }

    /** A simple plan for a period, built from what was logged and what is already booked. */
    @GetMapping("/plan")
    Map<String, Object> plan(@AuthenticationPrincipal Jwt j, @RequestParam(defaultValue = "7") int days) {
        UUID u = core.gate(j); LocalDate today = zones.today(u); int n = Math.max(1, Math.min(days, 366)); var p = core.profileRow(u);
        double avgActive = jdbc.sql("select coalesce(sum(minutes), 0) / 14.0 from health_activities where user_id = ? and log_date > ?").param(u).param(today.minusDays(14)).query(Double.class).single();
        int activeGoal = num(p.get("goalActiveMin"), 30); int step = (int) Math.min(activeGoal, Math.round((avgActive + 5) / 5) * 5);
        List<String> habits = new ArrayList<>();
        habits.add("Move about " + Math.max(10, step) + " minutes a day, then add 5 minutes when that feels easy (your goal is " + activeGoal + ").");
        habits.add("Keep the same bedtime on most nights and aim for " + (p.get("goalSleepHours") == null ? "8" : p.get("goalSleepHours")) + " hours.");
        if (!Boolean.FALSE.equals(p.get("waterGoalOn"))) habits.add("Keep water handy; your daily goal is " + num(p.get("goalWaterMl"), 2000) + " ml.");
        habits.add("Two short strength sessions and at least one rest day each week.");
        habits.add("A few minutes of breathing or quiet time on busy days.");
        Map<String, Object> r = new LinkedHashMap<>(); r.put("days", n); r.put("habits", habits);
        r.put("appointments", Crud.rows(jdbc.sql("select title, on_date, kind from health_appointments where user_id = ? and not done and on_date between ? and ? order by on_date").param(u).param(today).param(today.plusDays(n)).query().listOfRows()));
        r.put("expiring", Crud.rows(jdbc.sql("select title, expires_on, category from health_records where user_id = ? and expires_on between ? and ? order by expires_on").param(u).param(today).param(today.plusDays(Math.max(n, 30))).query().listOfRows()));
        r.put("note", "A general plan to adjust as you like, not medical advice.");
        return r;
    }

    // ---- reminders for the phone ----
    /** Every reminder the phone should hold. Text never names a medicine or a condition. */
    @GetMapping("/reminders")
    List<Map<String, Object>> reminders(@AuthenticationPrincipal Jwt j) {
        UUID u = uidConsented(j); if (u == null) return List.of(); LocalDateTime now = LocalDateTime.now(zones.of(u)); LocalDate today = now.toLocalDate();
        List<Map<String, Object>> out = new ArrayList<>(); Set<String> daily = new TreeSet<>(); Set<String> dated = new TreeSet<>();
        for (var m : jdbc.sql("select times, start_date, end_date from health_medications where user_id = ? and active and times is not null").param(u).query().listOfRows()) {
            LocalDate start = m.get("start_date") == null ? today : ((java.sql.Date) m.get("start_date")).toLocalDate(), end = m.get("end_date") == null ? null : ((java.sql.Date) m.get("end_date")).toLocalDate();
            for (String t : ((String) m.get("times")).split(",")) {
                if (end == null && !start.isAfter(today)) daily.add(t);
                else for (LocalDate d = today.isAfter(start) ? today : start; !d.isAfter(today.plusDays(13)) && (end == null || !d.isAfter(end)); d = d.plusDays(1)) if (d.atTime(LocalTime.parse(t)).isAfter(now)) dated.add(d + "T" + t);
            }
        }
        daily.forEach(t -> out.add(alert("Medicine reminder", "Open Livoriyo to see what is due", t, null)));
        dated.stream().filter(x -> !daily.contains(x.substring(11))).limit(30).forEach(x -> out.add(alert("Medicine reminder", "Open Livoriyo to see what is due", x.substring(11), x.substring(0, 10))));
        Map<String, String[]> text = Map.of("water", new String[]{"Water break", "Have some water if you like"}, "move", new String[]{"Time to move", "Stand up and stretch for a minute"}, "eyes", new String[]{"Rest your eyes", "Look about 6 metres away for 20 seconds"},
            "bedtime", new String[]{"Wind down", "Time to get ready for bed"}, "checkin", new String[]{"Daily check-in", "How are you today?"}, "exercise", new String[]{"Exercise time", "Your planned session"}, "meal", new String[]{"Meal time", "Take a proper break to eat"});
        for (var r : jdbc.sql("select kind, times from health_reminders where user_id = ? and active").param(u).query().listOfRows()) {
            String[] x = text.get((String) r.get("kind")); for (String t : ((String) r.get("times")).split(",")) out.add(alert(x[0], x[1], t, null));
        }
        for (var a : jdbc.sql("select on_date from health_appointments where user_id = ? and not done and on_date > ? order by on_date limit 10").param(u).param(today).query(java.sql.Date.class).list()) {
            LocalDate before = a.toLocalDate().minusDays(1); if (before.atTime(18, 0).isAfter(now)) out.add(alert("Visit tomorrow", "Open Livoriyo for details", "18:00", before.toString()));
        }
        return out;
    }
    private UUID uidConsented(Jwt j) { UUID u = UUID.fromString(j.getSubject()); return core.consented(u) ? u : null; }
    private static Map<String, Object> alert(String title, String body, String time, String date) { Map<String, Object> m = new LinkedHashMap<>(); m.put("title", title); m.put("body", body); m.put("time", time); m.put("date", date); return m; }

    // ---- private rewards ----
    /** Badges counted from the person's own logs. Never ranked, shared or lost by missing a day. */
    @GetMapping("/achievements")
    Map<String, Object> achievements(@AuthenticationPrincipal Jwt j) {
        UUID u = core.gate(j); var p = core.profileRow(u);
        int logged = count("select count(*) from (select log_date from health_activities where user_id = :u union select log_date from health_water where user_id = :u union select log_date from health_sleep where user_id = :u union select log_date from health_meals where user_id = :u) x", u, null),
            moves = count("select count(*) from health_activities where user_id = :u", u, null), nights = count("select count(distinct log_date) from health_sleep where user_id = :u", u, null),
            water = count("select count(*) from (select log_date from health_water where user_id = :u group by log_date having sum(ml) >= :x) x", u, num(p.get("goalWaterMl"), 2000)),
            calm = count("select count(*) from health_sessions where user_id = :u", u, null), sets = count("select count(distinct log_date) from health_sets where user_id = :u", u, null);
        List<Map<String, Object>> badges = new ArrayList<>();
        Object[][] defs = {{"First steps", logged, 1}, {"A week of logs", logged, 7}, {"A month of logs", logged, 30}, {"On the move", moves, 10}, {"Sleep diarist", nights, 14}, {"Well watered", water, 7}, {"Calm moments", calm, 5}, {"Stronger", sets, 8}};
        for (var d : defs) badges.add(Map.of("name", d[0], "have", Math.min((int) d[1], (int) d[2]), "need", d[2], "earned", (int) d[1] >= (int) d[2]));
        return Map.of("xp", logged * 10 + calm * 5 + sets * 5, "badges", badges);
    }
    private int count(String sql, UUID u, Object x) { var q = jdbc.sql(sql).param("u", u); if (x != null) q = q.param("x", x); return q.query(Integer.class).single(); }

    // ---- CSV ----
    private static final Map<String, String> TABLES = Map.ofEntries(Map.entry("activities", "health_activities"),
        Map.entry("water", "health_water"),
        Map.entry("sleep", "health_sleep"),
        Map.entry("meals", "health_meals"),
        Map.entry("measurements", "health_measurements"),
        Map.entry("symptoms", "health_symptoms"),
        Map.entry("checkins", "health_checkins"),
        Map.entry("sets", "health_sets"),
        Map.entry("labs", "health_labs"),
        Map.entry("records", "health_records"),
        Map.entry("sessions", "health_sessions"));
    @GetMapping(value = "/csv", produces = "text/csv;charset=UTF-8")
    String csv(@AuthenticationPrincipal Jwt j, @RequestParam String res, @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        UUID u = UUID.fromString(j.getSubject()); String t = TABLES.get(res); if (t == null) throw bad("Unknown list");
        var rows = jdbc.sql("select * from " + t + " where user_id = ? and log_date between ? and ? order by log_date").param(u).param(from == null ? LocalDate.of(1900, 1, 1) : from).param(to == null ? LocalDate.of(2999, 1, 1) : to).query().listOfRows();
        var sb = new StringBuilder(); boolean head = true;
        for (var r : rows) {
            r.remove("id"); r.remove("user_id"); r.remove("created_at");
            if (head) { sb.append(String.join(",", r.keySet())).append('\n'); head = false; }
            sb.append(String.join(",", r.values().stream().map(HealthPlusController::cell).toList())).append('\n');
        }
        return sb.toString();
    }
    /** Quotes text and stops spreadsheet programs from running a cell as a formula. */
    static String cell(Object o) {
        if (o == null) return ""; String s = o.toString(); if (o instanceof String && !s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) s = "'" + s;
        return s.contains(",") || s.contains("\"") || s.contains("\n") || s.contains("\r") ? "\"" + s.replace("\"", "\"\"") + "\"" : s;
    }

    // ---- sharing ----
    private static final Set<String> SECTIONS = Set.of("today", "medicines", "visits", "emergency");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static String hash(String code) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(code.strip().toUpperCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8))); } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); } }

    /** Makes a one-time code, valid for a day, that lets one other account read the chosen sections until revoked. */
    @PostMapping("/shares")
    Map<String, Object> share(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = core.gate(j);
        if (!(b.get("sections") instanceof List<?> list) || list.isEmpty() || !SECTIONS.containsAll(list.stream().map(String::valueOf).toList())) throw bad("Choose what to share: today, medicines, visits, emergency");
        String letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; var code = new StringBuilder(); for (int i = 0; i < 10; i++) code.append(letters.charAt(RANDOM.nextInt(letters.length())));
        String label = b.get("label") == null ? null : b.get("label").toString(); if (label != null && label.length() > 60) label = label.substring(0, 60);
        jdbc.sql("insert into health_shares(owner_id, label, sections, code_hash, code_expires) values (?,?,?,?, now() + interval '1 day')").param(u).param(label).param(String.join(",", list.stream().map(String::valueOf).distinct().toList())).param(hash(code.toString())).update();
        return Map.of("code", code.toString());
    }
    @PostMapping("/shares/claim")
    Map<String, Object> claim(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = UUID.fromString(j.getSubject()); String code = String.valueOf(b.get("code"));
        int n = jdbc.sql("update health_shares set viewer_id = ?, code_hash = null, code_expires = null where code_hash = ? and code_expires > now() and owner_id <> ?").param(u).param(hash(code)).param(u).update();
        if (n == 0) throw ApiException.notFound("Code");
        return Map.of("joined", true);
    }
    /** What I share, and what others share with me. */
    @GetMapping("/shares")
    Map<String, Object> shares(@AuthenticationPrincipal Jwt j) {
        UUID u = UUID.fromString(j.getSubject());
        return Map.of("mine", Crud.rows(jdbc.sql("select s.id, s.label, s.sections, coalesce(v.display_name, 'waiting for code') who, v.email, s.last_viewed_at from health_shares s left join users v on v.id = s.viewer_id where s.owner_id = ? and (s.viewer_id is not null or s.code_expires > now()) order by s.created_at").param(u).query().listOfRows()),
            "withMe", Crud.rows(jdbc.sql("select s.id, s.sections, o.display_name who from health_shares s join users o on o.id = s.owner_id where s.viewer_id = ? order by s.created_at").param(u).query().listOfRows()));
    }
    /** The owner revokes, or the viewer leaves. */
    @DeleteMapping("/shares/{id}")
    void unshare(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = UUID.fromString(j.getSubject());
        if (jdbc.sql("delete from health_shares where id = ? and (owner_id = ? or viewer_id = ?)").param(id).param(u).param(u).update() == 0) throw ApiException.notFound("Share");
    }
    @GetMapping("/shares/{id}/view")
    Map<String, Object> view(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = UUID.fromString(j.getSubject());
        var s = jdbc.sql("select owner_id, sections from health_shares where id = ? and viewer_id = ?").param(id).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Share"));
        UUID owner = (UUID) s.get("owner_id"); if (!core.consented(owner)) throw new ApiException(HttpStatus.CONFLICT, "They have turned health tracking off");
        var sections = Set.of(((String) s.get("sections")).split(",")); Map<String, Object> r = new LinkedHashMap<>(); LocalDate today = zones.today(owner); var p = core.profileRow(owner);
        if (sections.contains("today")) { var d = core.day(owner, today); d.remove("kcalLogged"); d.remove("sleepSource"); d.remove("mood"); r.put("today", d); }
        if (sections.contains("medicines")) r.put("medicines", Crud.rows(jdbc.sql("select m.name, m.dose_text, m.times, (select count(*) from health_doses d where d.medication_id = m.id and d.dose_date = ? and d.status = 'taken') taken_today from health_medications m where m.user_id = ? and m.active order by lower(m.name)").param(today).param(owner).query().listOfRows()));
        if (sections.contains("visits")) r.put("visits", Crud.rows(jdbc.sql("select title, on_date, at_time, provider from health_appointments where user_id = ? and not done and on_date >= ? order by on_date limit 10").param(owner).param(today).query().listOfRows()));
        if (sections.contains("emergency")) { Map<String, Object> e = new LinkedHashMap<>(); for (String k : List.of("bloodGroup", "allergies", "conditions", "emergencyName", "emergencyPhone")) e.put(k, p.get(k)); r.put("emergency", e); }
        jdbc.sql("update health_shares set last_viewed_at = now() where id = ?").param(id).update();
        return r;
    }

    // ---- opt-in coach ----
    /** Sends only seven-day averages, goals and the typed question. Never medicines, conditions, symptoms, readings, cycle or records. */
    @PostMapping("/coach")
    Map<String, Object> coach(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = core.gate(j); var p = core.profileRow(u);
        String q = b.get("question") == null ? "" : b.get("question").toString().strip(); if (q.length() > 500) throw bad("Keep the question under 500 characters");
        // safety replies are fixed text, work without opt-in and never reach a model
        var kind = SafetyPolicy.classify(q); if (kind != SafetyPolicy.Kind.NONE) return Map.of("text", SafetyPolicy.crisisReply(kind, "Livoriyo"), "safety", true);
        if (HealthGuides.urgent(q)) return Map.of("text", HealthGuides.URGENT_REPLY, "safety", true);
        if (!Boolean.TRUE.equals(p.get("aiOptIn"))) throw new ApiException(HttpStatus.CONFLICT, "Turn on AI for health first");
        UUID ws = jdbc.sql("select workspace_id from workspace_members where user_id = ? order by workspace_id limit 1").param(u).query(UUID.class).single();
        LocalDate today = zones.today(u); var lines = new StringBuilder("Averages over the last 7 days (only days with data):\n");
        List<Map<String, Object>> days = new ArrayList<>(); for (int i = 6; i >= 0; i--) days.add(core.day(u, today.minusDays(i)));
        for (String[] f : new String[][]{{"sleepMinutes", "sleep minutes"}, {"activeMinutes", "active minutes"}, {"steps", "steps"}, {"waterMl", "water ml"}, {"mood", "mood 1-5"}}) {
            var v = days.stream().map(d -> (Number) d.get(f[0])).filter(Objects::nonNull).toList();
            if (!v.isEmpty()) lines.append(f[1]).append(": ").append(Math.round(v.stream().mapToDouble(Number::doubleValue).average().orElse(0))).append(" (").append(v.size()).append(" days)\n");
        }
        var reply = gateway.complete(u, ws, "chat", "health coach", List.of(
            new LlmClient.Msg("system", "You are a general wellness helper, not a clinician. Use only the numbers given. Never diagnose, name likely diseases, comment on medicines, supplements or doses, or suggest calorie limits, fasting or weight targets. For symptoms or medical questions say to see a doctor or pharmacist. Separate what the data shows from general tips, say why you suggest something, and say when data is missing. You have no feelings and must not guilt the person. At most 150 words."),
            new LlmClient.Msg("user", lines + "Question: " + (q.isEmpty() ? "Give me two or three gentle ideas for this week." : SafetyPolicy.scrub(q)))), 600, 0.3, false);
        return Map.of("text", reply.text(), "provider", reply.provider(), "safety", false);
    }
}
