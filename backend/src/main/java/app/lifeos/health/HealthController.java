package app.lifeos.health;

import app.lifeos.common.*;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * Health and wellness records of the signed-in user (no workspace: nobody else can read them). Logging needs explicit consent;
 * export and deletion work without it. Nothing here is sent to any AI provider.
 */
@RestController
@RequestMapping("/api/v1/me/health")
public class HealthController {
    static final int CONSENT_VERSION = 1;
    static final String DISCLAIMER = "Livoriyo records and organises what you enter. It does not diagnose, prescribe or monitor you, and it is not an emergency service. In an emergency call your local number (112 in India).";
    private record Kind(String table, List<String> cols, String order, boolean dated, List<String> required) {}
    private static Kind kind(String table, String order, boolean dated, String required, String... cols) { return new Kind(table, List.of(cols), order, dated, required.isEmpty() ? List.of() : List.of(required.split(","))); }
    private static final Map<String, Kind> KINDS = new LinkedHashMap<>();
    static {
        String newest = "log_date desc, created_at desc";
        KINDS.put("activities", kind("health_activities", newest, true, "", "log_date:date", "kind:text", "minutes:int", "distance_km:numeric", "steps:int", "intensity:text", "calories:int", "notes:text"));
        KINDS.put("water", kind("health_water", newest, true, "ml", "log_date:date", "ml:int", "beverage:text"));
        KINDS.put("sleep", kind("health_sleep", newest, true, "", "log_date:date", "bed_time:time", "wake_time:time", "minutes:int", "quality:int", "interruptions:int", "nap:boolean", "notes:text"));
        KINDS.put("meals", kind("health_meals", newest, true, "name", "log_date:date", "slot:text", "name:text", "kcal:int", "protein_g:numeric", "carbs_g:numeric", "fat_g:numeric", "fibre_g:numeric", "favourite:boolean", "notes:text"));
        KINDS.put("measurements", kind("health_measurements", "log_date desc, log_time desc nulls last, created_at desc", true, "kind,value", "log_date:date", "log_time:time", "kind:text", "value:numeric", "value2:numeric", "unit:text", "context:text", "notes:text"));
        KINDS.put("symptoms", kind("health_symptoms", newest, true, "name", "log_date:date", "name:text", "severity:int", "duration_min:int", "triggers:text", "notes:text"));
        KINDS.put("medications", kind("health_medications", "active desc, lower(name)", false, "name", "name:text", "kind:text", "dose_text:text", "times:text", "start_date:date", "end_date:date", "stock:numeric", "per_dose:numeric", "refill_at:numeric", "active:boolean", "notes:text"));
        KINDS.put("appointments", kind("health_appointments", "done, on_date, at_time", false, "title,onDate", "kind:text", "title:text", "on_date:date", "at_time:time", "provider:text", "notes:text", "done:boolean"));
        KINDS.put("sets", kind("health_sets", newest, true, "exercise", "log_date:date", "exercise:text", "sets:int", "reps:int", "weight_kg:numeric", "seconds:int", "notes:text"));
        KINDS.put("routines", kind("health_routines", "lower(name)", false, "name", "name:text", "items:text", "days:text", "notes:text"));
        KINDS.put("mealplan", kind("health_meal_plan", "plan_date, slot", false, "name,planDate", "plan_date:date", "slot:text", "name:text", "ingredients:text"));
        KINDS.put("labs", kind("health_labs", newest, true, "test,value", "log_date:date", "test:text", "value:numeric", "unit:text", "ref_low:numeric", "ref_high:numeric", "lab:text", "notes:text"));
        KINDS.put("records", kind("health_records", newest, true, "title", "log_date:date", "category:text", "title:text", "provider:text", "cost:numeric", "expires_on:date", "notes:text"));
        KINDS.put("cycles", kind("health_cycles", "start_date desc", false, "startDate", "start_date:date", "end_date:date", "flow:text", "notes:text"));
        KINDS.put("checkins", kind("health_checkins", newest, true, "", "log_date:date", "energy:int", "soreness:int", "stress:int", "notes:text"));
        KINDS.put("sessions", kind("health_sessions", newest, true, "minutes", "log_date:date", "kind:text", "minutes:int", "notes:text"));
        KINDS.put("reminders", kind("health_reminders", "kind, times", false, "times", "kind:text", "times:text", "active:boolean"));
    }
    /** kind -> unit, lowest and highest value accepted. The limits only catch typing mistakes; they say nothing about what is healthy. */
    static final Map<String, String[]> MEASURES = new LinkedHashMap<>();
    static {
        for (String[] m : new String[][]{{"weight", "kg", "1", "500"}, {"heart_rate", "bpm", "20", "260"}, {"resting_heart_rate", "bpm", "20", "220"}, {"hrv", "ms", "1", "400"}, {"blood_pressure", "mmHg", "40", "300"},
            {"spo2", "%", "40", "100"}, {"temperature", "°C", "30", "45"}, {"glucose", "mg/dL", "10", "1000"}, {"hba1c", "%", "2", "25"}, {"respiratory_rate", "/min", "4", "80"}, {"waist", "cm", "20", "250"}, {"body_fat", "%", "1", "75"}})
            MEASURES.put(m[0], new String[]{m[1], m[2], m[3]});
    }

    private final JdbcClient jdbc; private final UserZone zones;
    public HealthController(JdbcClient jdbc, UserZone zones) { this.jdbc = jdbc; this.zones = zones; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }

    Map<String, Object> profileRow(UUID u) { return Crud.rows(jdbc.sql("select * from health_profiles where user_id = ?").param(u).query().listOfRows()).stream().findFirst().orElseGet(LinkedHashMap::new); }
    boolean consented(UUID u) { return profileRow(u).get("consentAt") != null; }
    UUID gate(Jwt j) { UUID u = uid(j); if (!consented(u)) throw new ApiException(HttpStatus.CONFLICT, "Allow health tracking first"); return u; }

    // ---- consent and profile ----
    @GetMapping("/profile")
    Map<String, Object> profile(@AuthenticationPrincipal Jwt j) {
        var p = profileRow(uid(j)); p.remove("userId"); p.put("consented", p.get("consentAt") != null); p.put("disclaimer", DISCLAIMER); p.put("measures", MEASURES.entrySet().stream().map(e -> Map.of("kind", e.getKey(), "unit", e.getValue()[0])).toList()); return p;
    }
    @PostMapping("/consent")
    Map<String, Object> consent(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        if (!Boolean.TRUE.equals(b.get("agree"))) throw bad("agree must be true");
        jdbc.sql("insert into health_profiles(user_id, consent_at, consent_version) values (?, now(), ?) on conflict (user_id) do update set consent_at = now(), consent_version = excluded.consent_version").param(uid(j)).param(CONSENT_VERSION).update();
        return profile(j);
    }
    /** Stops all reading and writing of health records until consent is given again. The records stay until deleted. */
    @DeleteMapping("/consent") Map<String, Object> withdraw(@AuthenticationPrincipal Jwt j) { jdbc.sql("update health_profiles set consent_at = null where user_id = ?").param(uid(j)).update(); return profile(j); }

    private static final List<String> PROFILE = List.of("birth_date:date", "height_cm:numeric", "activity_level:text", "diet:text", "allergies:text", "conditions:text", "limitations:text", "blood_group:text",
        "emergency_name:text", "emergency_phone:text", "goal_steps:int", "goal_active_min:int", "goal_sleep_hours:numeric", "goal_water_ml:int", "water_goal_on:boolean", "ai_opt_in:boolean");
    @PutMapping("/profile")
    Map<String, Object> saveProfile(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = gate(j); if (b.containsKey("waterGoalOn") && b.get("waterGoalOn") == null) b.remove("waterGoalOn"); if (b.containsKey("aiOptIn") && b.get("aiOptIn") == null) b.remove("aiOptIn");
        if (PROFILE.stream().anyMatch(c -> b.containsKey(Crud.camel(c.split(":")[0])))) Crud.update(jdbc, "health_profiles", "user_id = :u", Map.of("u", u), PROFILE, b, null);
        return profile(j);
    }

    // ---- records ----
    private Kind of(String name) { Kind k = KINDS.get(name); if (k == null) throw ApiException.notFound("Resource"); return k; }

    @GetMapping("/{res}")
    List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable String res, @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to, @RequestParam(required = false) String kind) {
        UUID u = gate(j); Kind k = of(res); String date = res.equals("appointments") ? "on_date" : "log_date"; boolean range = k.dated() || res.equals("appointments");
        var sql = new StringBuilder("select * from " + k.table() + " where user_id = :u"); Map<String, Object> p = new HashMap<>(); p.put("u", u);
        if (range && from != null) { sql.append(" and " + date + " >= :from"); p.put("from", from); }
        if (range && to != null) { sql.append(" and " + date + " <= :to"); p.put("to", to); }
        if (res.equals("measurements") && kind != null) { sql.append(" and kind = :kind"); p.put("kind", kind); }
        var rows = Crud.rows(jdbc.sql(sql.append(" order by " + k.order() + " limit 500").toString()).params(p).query().listOfRows()); rows.forEach(r -> r.remove("userId")); return rows;
    }
    @PostMapping("/{res}")
    Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable String res, @RequestBody Map<String, Object> b) {
        UUID u = gate(j); Kind k = of(res); Map<String, Object> v = new HashMap<>(b); v.values().removeIf(x -> x == null || "".equals(x));
        if (k.dated()) v.putIfAbsent("logDate", zones.today(u).toString());
        prepare(u, res, v, v);
        return Map.of("id", Crud.insert(jdbc, k.table(), Map.of("user_id", u), k.cols(), v, k.required().toArray(new String[0])));
    }
    @PatchMapping("/{res}/{id}")
    void patch(@AuthenticationPrincipal Jwt j, @PathVariable String res, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = gate(j); Kind k = of(res); Map<String, Object> v = new HashMap<>(b);
        var old = Crud.rows(jdbc.sql("select * from " + k.table() + " where id = ? and user_id = ?").param(id).param(u).query().listOfRows()).stream().findFirst().orElseThrow(() -> ApiException.notFound("Record"));
        Map<String, Object> merged = new HashMap<>(old); merged.putAll(v);
        prepare(u, res, v, merged);
        // optional columns with a default keep their value when a form sends them empty
        for (String c : List.of("logDate", "kind", "slot", "beverage", "perDose", "active", "done", "nap", "unit", "sets", "category", "favourite", "planDate")) if (v.containsKey(c) && (v.get(c) == null || "".equals(v.get(c)))) v.remove(c);
        Crud.update(jdbc, k.table(), "id = :id and user_id = :u", Map.of("id", id, "u", u), k.cols(), v, null);
    }
    @DeleteMapping("/{res}/{id}")
    void delete(@AuthenticationPrincipal Jwt j, @PathVariable String res, @PathVariable UUID id) {
        UUID u = gate(j); Kind k = of(res);
        if (jdbc.sql("delete from " + k.table() + " where id = ? and user_id = ?").param(id).param(u).update() == 0) throw ApiException.notFound("Record");
    }

    /** Checks and derived values; {@code all} is the record as it will be after saving. */
    private void prepare(UUID u, String res, Map<String, Object> v, Map<String, Object> all) {
        v.remove("source");
        Object d = v.get("logDate");
        if (d != null && !d.toString().isBlank() && parseDate(d).isAfter(zones.today(u).plusDays(1))) throw bad("Cannot log future days");
        if (res.equals("sleep") && (v.containsKey("bedTime") || v.containsKey("wakeTime"))) {
            Object bed = all.get("bedTime"), wake = all.get("wakeTime");
            if (bed != null && wake != null && !bed.toString().isBlank() && !wake.toString().isBlank()) {
                try { v.put("minutes", HealthMath.sleepMinutes(LocalTime.parse(bed.toString()), LocalTime.parse(wake.toString()))); } catch (java.time.DateTimeException e) { throw bad("Times must look like 23:30"); }
            }
        }
        if (res.equals("sleep") && (all.get("minutes") == null || "".equals(all.get("minutes"))) && v.get("minutes") == null) throw bad("Enter bed and wake times, or the minutes slept");
        if (res.equals("measurements")) {
            String[] m = MEASURES.get(String.valueOf(all.get("kind"))); if (m == null) throw bad("Unknown measurement");
            v.put("unit", m[0]); check(all.get("value"), m, "value");
            if ("blood_pressure".equals(all.get("kind"))) { if (all.get("value2") == null || "".equals(all.get("value2"))) throw bad("Enter both numbers of the blood pressure"); check(all.get("value2"), m, "value2"); }
            else if (v.get("value2") != null) v.put("value2", null);
        }
    }
    private static void check(Object value, String[] m, String name) {
        BigDecimal n; try { n = new BigDecimal(String.valueOf(value)); } catch (NumberFormatException e) { throw bad(name + " must be a number"); }
        if (n.compareTo(new BigDecimal(m[1])) < 0 || n.compareTo(new BigDecimal(m[2])) > 0) throw bad(name + " should be between " + m[1] + " and " + m[2] + " " + m[0]);
    }
    private static LocalDate parseDate(Object o) { try { return o instanceof java.sql.Date s ? s.toLocalDate() : LocalDate.parse(o.toString()); } catch (java.time.DateTimeException e) { throw bad("Dates must look like 2026-12-23"); } }

    // ---- medicines taken ----
    @PostMapping("/doses")
    @Transactional
    Map<String, Object> dose(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = gate(j); UUID id; LocalDate date; LocalTime time;
        try { id = UUID.fromString(String.valueOf(b.get("medicationId"))); date = b.get("date") == null ? zones.today(u) : LocalDate.parse(b.get("date").toString()); time = LocalTime.parse(String.valueOf(b.get("time"))); }
        catch (IllegalArgumentException | java.time.DateTimeException e) { throw bad("medicationId, date and time are needed"); }
        if (date.isAfter(zones.today(u))) throw bad("Cannot record future doses");
        var med = jdbc.sql("select stock, per_dose from health_medications where id = ? and user_id = ? for update").param(id).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Medicine"));
        Object status = b.get("status"); if (status != null && !List.of("taken", "skipped").contains(status)) throw bad("status must be taken or skipped");
        // undo whatever this dose had taken from the stock, then apply the new status
        BigDecimal back = jdbc.sql("delete from health_doses where medication_id = ? and dose_date = ? and dose_time = ? returning stock_used").param(id).param(date).param(time).query(BigDecimal.class).optional().orElse(BigDecimal.ZERO);
        BigDecimal stock = (BigDecimal) med.get("stock"), used = BigDecimal.ZERO;
        if (stock != null) { stock = stock.add(back); if ("taken".equals(status)) { used = stock.min((BigDecimal) med.get("per_dose")); stock = stock.subtract(used); } jdbc.sql("update health_medications set stock = ? where id = ?").param(stock).param(id).update(); }
        if (status != null) jdbc.sql("insert into health_doses(medication_id, dose_date, dose_time, status, stock_used) values (?,?,?,?,?)").param(id).param(date).param(time).param(status).param(used).update();
        Map<String, Object> r = new LinkedHashMap<>(); r.put("status", status); r.put("stock", stock); return r;
    }

    // ---- dashboard ----
    private BigDecimal sum(String sql, UUID u, LocalDate d) { return jdbc.sql(sql).param(u).param(d).query(BigDecimal.class).optional().orElse(null); }
    /** A check-in from the Wellbeing screen (mood, sleep, water...), averaged over the person's workspaces. */
    private Double checkIn(UUID u, String code, LocalDate d) {
        return jdbc.sql("select avg(l.value) from wellness_logs l join wellness_metrics m on m.id = l.metric_id where m.user_id = ? and m.code = ? and l.log_date = ?").param(u).param(code).param(d).query((rs, n) -> { BigDecimal x = rs.getBigDecimal(1); return x == null ? -1 : x.doubleValue(); }).single() instanceof Double v && v >= 0 ? v : null;
    }
    Map<String, Object> day(UUID u, LocalDate d) {
        Map<String, Object> o = new LinkedHashMap<>(); o.put("date", d.toString());
        BigDecimal steps = sum("select sum(steps) from health_activities where user_id = ? and log_date = ?", u, d), active = sum("select sum(minutes) from health_activities where user_id = ? and log_date = ?", u, d),
            distance = sum("select sum(distance_km) from health_activities where user_id = ? and log_date = ?", u, d), water = sum("select sum(ml) from health_water where user_id = ? and log_date = ?", u, d),
            sleep = sum("select sum(minutes) from health_sleep where user_id = ? and log_date = ?", u, d), kcal = sum("select sum(kcal) from health_meals where user_id = ? and log_date = ?", u, d);
        Integer sleepMin = sleep == null ? null : sleep.intValue(); String sleepSource = sleep == null ? null : "Sleep diary";
        if (sleepMin == null) { Double h = checkIn(u, "sleep", d); if (h != null) { sleepMin = (int) Math.round(h * 60); sleepSource = "Wellbeing check-in"; } }
        o.put("steps", steps); o.put("activeMinutes", active); o.put("distanceKm", distance); o.put("waterMl", water); o.put("sleepMinutes", sleepMin); o.put("sleepSource", sleepSource); o.put("kcalLogged", kcal); o.put("mood", checkIn(u, "mood", d));
        return o;
    }

    @GetMapping("/summary")
    Map<String, Object> summary(@AuthenticationPrincipal Jwt j, @RequestParam(required = false) LocalDate date) {
        UUID u = gate(j); ZoneId zone = zones.of(u); LocalDateTime now = LocalDateTime.now(zone); LocalDate d = date != null ? date : now.toLocalDate();
        var p = profileRow(u); Map<String, Object> o = day(u, d);
        int stepsGoal = number(p.get("goalSteps"), 8000), activeGoal = number(p.get("goalActiveMin"), 30); double sleepGoal = p.get("goalSleepHours") == null ? 8 : ((BigDecimal) p.get("goalSleepHours")).doubleValue();
        Integer waterGoal = Boolean.FALSE.equals(p.get("waterGoalOn")) ? null : number(p.get("goalWaterMl"), 2000);
        Map<String, Object> goals = new LinkedHashMap<>(); goals.put("steps", stepsGoal); goals.put("activeMinutes", activeGoal); goals.put("sleepHours", sleepGoal); goals.put("waterMl", waterGoal); o.put("goals", goals);
        BigDecimal active = (BigDecimal) o.get("activeMinutes"), water = (BigDecimal) o.get("waterMl");
        o.put("score", HealthMath.score(active == null ? null : active.intValue(), activeGoal, (Integer) o.get("sleepMinutes"), sleepGoal, water == null ? null : water.intValue(), waterGoal, (Double) o.get("mood")));
        // medicines due on this day, with what was recorded
        List<Map<String, Object>> doses = new ArrayList<>(); List<Map<String, Object>> refills = new ArrayList<>(); int due = 0, taken = 0;
        for (var m : Crud.rows(jdbc.sql("select * from health_medications where user_id = ? and active order by lower(name)").param(u).query().listOfRows())) {
            if (m.get("stock") != null && m.get("refillAt") != null && ((BigDecimal) m.get("stock")).compareTo((BigDecimal) m.get("refillAt")) <= 0) refills.add(Map.of("id", m.get("id"), "name", m.get("name"), "stock", m.get("stock")));
            List<LocalTime> times = m.get("times") == null ? List.of() : Arrays.stream(((String) m.get("times")).split(",")).map(LocalTime::parse).toList(); if (times.isEmpty()) continue;
            LocalDate start = m.get("startDate") == null ? ((java.sql.Timestamp) m.get("createdAt")).toInstant().atZone(zone).toLocalDate() : ((java.sql.Date) m.get("startDate")).toLocalDate();
            LocalDate end = m.get("endDate") == null ? null : ((java.sql.Date) m.get("endDate")).toLocalDate();
            if (!d.isBefore(start) && (end == null || !d.isAfter(end))) for (LocalTime t : times) {
                String status = jdbc.sql("select status from health_doses where medication_id = ? and dose_date = ? and dose_time = ?").param(m.get("id")).param(d).param(t).query(String.class).optional().orElse(null);
                Map<String, Object> x = new LinkedHashMap<>(); x.put("medicationId", m.get("id")); x.put("name", m.get("name")); x.put("dose", m.get("doseText")); x.put("time", t.toString()); x.put("status", status); x.put("overdue", status == null && !d.atTime(t).isAfter(now)); doses.add(x);
            }
            LocalDate from = now.toLocalDate().minusDays(29);
            int n = HealthMath.dosesDue(times, from, now.toLocalDate(), start, end, now); due += n;
            taken += Math.min(n, jdbc.sql("select count(*) from health_doses where medication_id = ? and dose_date >= ? and status = 'taken'").param(m.get("id")).param(from.isAfter(start) ? from : start).query(Integer.class).single());
        }
        doses.sort(Comparator.comparing(x -> (String) x.get("time")));
        o.put("doses", doses); o.put("refills", refills); o.put("adherence", due == 0 ? null : Map.of("taken", taken, "due", due, "percent", Math.round(taken * 100.0 / due)));
        o.put("appointments", Crud.rows(jdbc.sql("select id, kind, title, on_date, at_time, provider from health_appointments where user_id = ? and not done and on_date >= ? order by on_date, at_time limit 5").param(u).param(d).query().listOfRows()));
        var latest = Crud.rows(jdbc.sql("select distinct on (kind) kind, value, value2, unit, log_date from health_measurements where user_id = ? order by kind, log_date desc, log_time desc nulls last, created_at desc").param(u).query().listOfRows()); o.put("latest", latest);
        Double weight = latest.stream().filter(m -> "weight".equals(m.get("kind"))).map(m -> ((BigDecimal) m.get("value")).doubleValue()).findFirst().orElse(null);
        o.put("bmi", HealthMath.adultBmi(p.get("birthDate") == null ? null : ((java.sql.Date) p.get("birthDate")).toLocalDate(), now.toLocalDate(), p.get("heightCm") == null ? null : ((BigDecimal) p.get("heightCm")).doubleValue(), weight));
        o.put("disclaimer", DISCLAIMER);
        return o;
    }
    private static int number(Object o, int otherwise) { return o == null ? otherwise : ((Number) o).intValue(); }

    @GetMapping("/trends")
    List<Map<String, Object>> trends(@AuthenticationPrincipal Jwt j, @RequestParam(defaultValue = "7") int days) {
        UUID u = gate(j); LocalDate to = zones.today(u); List<Map<String, Object>> out = new ArrayList<>();
        for (int i = Math.max(7, Math.min(days, 366)) - 1; i >= 0; i--) out.add(day(u, to.minusDays(i)));
        return out;
    }

    /** A short plain-text summary to read over before showing it to a doctor. */
    @GetMapping(value = "/report", produces = "text/plain;charset=UTF-8")
    String report(@AuthenticationPrincipal Jwt j, @RequestParam(defaultValue = "30") int days) {
        UUID u = gate(j); int n = Math.max(7, Math.min(days, 366)); LocalDate to = zones.today(u), from = to.minusDays(n - 1); var p = profileRow(u);
        var sb = new StringBuilder("Health summary, " + from + " to " + to + "\nEverything below was entered by the person (self-reported) unless it says otherwise. Not a medical record.\n");
        for (String[] f : new String[][]{{"birthDate", "Date of birth"}, {"heightCm", "Height (cm)"}, {"bloodGroup", "Blood group"}, {"allergies", "Allergies"}, {"conditions", "Conditions"}, {"limitations", "Physical limitations"}})
            if (p.get(f[0]) != null) sb.append(f[1]).append(": ").append(p.get(f[0])).append('\n');
        section(sb, "Medicines and supplements now", "select concat_ws(', ', name, dose_text, 'at ' || times) from health_medications where user_id = ? and active and ?::date is not null order by lower(name)", u, from);
        section(sb, "Measurements", "select concat_ws(' ', log_date::text, replace(kind, '_', ' '), trim_scale(value)::text || coalesce('/' || trim_scale(value2)::text, ''), unit) from health_measurements where user_id = ? and log_date >= ? order by kind, log_date", u, from);
        section(sb, "Lab results (copied from reports)", "select concat_ws(' ', log_date::text, test, trim_scale(value)::text, unit, case when ref_low is not null or ref_high is not null then '(lab range ' || coalesce(trim_scale(ref_low)::text, '') || '-' || coalesce(trim_scale(ref_high)::text, '') || ')' end) from health_labs where user_id = ? and log_date >= ? order by test, log_date", u, from);
        section(sb, "Symptoms", "select concat_ws(', ', log_date::text, name, 'severity ' || severity || '/10', triggers, notes) from health_symptoms where user_id = ? and log_date >= ? order by log_date", u, from);
        section(sb, "Averages on logged days", "select concat('Sleep ', round(avg(m) / 60, 1), ' h over ', count(*), ' days') from (select sum(minutes) m from health_sleep where user_id = ? and log_date >= ? group by log_date) x having count(*) > 0", u, from);
        section(sb, "Activity", "select concat(count(*), ' entries, ', coalesce(sum(minutes), 0), ' active minutes in total') from health_activities where user_id = ? and log_date >= ? having count(*) > 0", u, from);
        return sb.toString();
    }
    private void section(StringBuilder sb, String title, String sql, UUID u, LocalDate from) {
        var lines = jdbc.sql(sql).param(u).param(from).query(String.class).list(); if (lines.isEmpty()) return;
        sb.append('\n').append(title).append('\n'); lines.stream().limit(200).forEach(l -> sb.append("- ").append(l).append('\n'));
    }

    // ---- your data ----
    @GetMapping("/export")
    ResponseEntity<Map<String, Object>> export(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); Map<String, Object> out = new LinkedHashMap<>(); out.put("format", "livoriyo-health-v1"); out.put("exportedAt", Instant.now().toString());
        out.put("profile", profileRow(u));
        KINDS.forEach((name, k) -> out.put(name, plain(jdbc.sql("select * from " + k.table() + " where user_id = ? order by " + k.order()).param(u).query().listOfRows())));
        out.put("doses", plain(jdbc.sql("select d.* from health_doses d join health_medications m on m.id = d.medication_id where m.user_id = ? order by d.dose_date, d.dose_time").param(u).query().listOfRows()));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"livoriyo-health.json\"").header(HttpHeaders.CACHE_CONTROL, "private, no-store").body(out);
    }
    private static List<Map<String, Object>> plain(List<Map<String, Object>> rows) { return Crud.rows(rows); }
    /** Permanently deletes every health record and the health profile. Wellbeing check-ins belong to the Wellbeing screen and stay. */
    @DeleteMapping("/data")
    @Transactional
    Map<String, Object> erase(@AuthenticationPrincipal Jwt j, @RequestParam String confirm) {
        if (!"DELETE".equals(confirm)) throw bad("Pass confirm=DELETE");
        UUID u = uid(j); KINDS.values().forEach(k -> jdbc.sql("delete from " + k.table() + " where user_id = ?").param(u).update()); jdbc.sql("delete from health_shares where owner_id = ? or viewer_id = ?").param(u).param(u).update(); jdbc.sql("delete from health_profiles where user_id = ?").param(u).update();
        return Map.of("deleted", true);
    }
}
