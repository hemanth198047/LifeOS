package app.lifeos.experience;

import app.lifeos.common.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * ALIVE A1. Experience (mode, theme, motion), learner profile and safety defaults, all per user.
 * Age is self-declared and never verified here; minors get safe defaults that the user cannot switch off (guardian accounts arrive in A11).
 */
@RestController
@RequestMapping("/api/v1/me")
public class ExperienceController {
    static final Set<String> MODES = Set.of("child", "teen", "young_adult", "professional", "lifelong");
    static final Set<String> THEMES = Set.of("sunrise", "ocean", "forest", "space", "adventure", "creative", "scholar", "calm", "professional", "minimalist");
    static final Set<String> MOTION = Set.of("auto", "full", "reduced", "off"), AGES = Set.of("under13", "teen", "adult");
    private final JdbcClient jdbc; private final ObjectMapper json; private final app.lifeos.auth.AuthService auth;
    public ExperienceController(JdbcClient jdbc, ObjectMapper json, app.lifeos.auth.AuthService auth) { this.jdbc = jdbc; this.json = json; this.auth = auth; }

    static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    /** Used by the AI gateway: true when this user must stay in safe mode. */
    public static boolean safeMode(JdbcClient jdbc, UUID user) {
        return jdbc.sql("select coalesce((select safe_mode from safety_settings where user_id = ?), false) or coalesce((select age_group <> 'adult' from experience_prefs where user_id = ?), false)").param(user).param(user).query(Boolean.class).single();
    }

    @GetMapping("/experience") public Map<String, Object> experience(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); jdbc.sql("insert into experience_prefs(user_id) values (?) on conflict do nothing").param(u).update();
        var m = new LinkedHashMap<>(jdbc.sql("select age_group, experience_mode, theme, motion, intensity, focus_mode, text_scale, day_night, family_controls from experience_prefs where user_id = ?").param(u).query().singleRow());
        boolean linked = jdbc.sql("select exists(select 1 from guardian_links where (guardian_id = ? or child_id = ?) and status = 'active')").param(u).param(u).query(Boolean.class).single();
        m.put("guardian_linked", linked);
        m.put("guardian_visible", linked || !"adult".equals(m.get("age_group")) || Boolean.TRUE.equals(m.get("family_controls")));
        m.put("options", Map.of("modes", MODES, "themes", THEMES, "motion", MOTION, "ageGroups", AGES)); return m;
    }

    @PutMapping("/experience") public Map<String, Object> saveExperience(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); experience(j); var cur = jdbc.sql("select * from experience_prefs where user_id = ?").param(u).query().singleRow();
        String age = pick(b, "age_group", AGES, (String) cur.get("age_group")), mode = pick(b, "experience_mode", MODES, (String) cur.get("experience_mode")), theme = pick(b, "theme", THEMES, (String) cur.get("theme")), motion = pick(b, "motion", MOTION, (String) cur.get("motion"));
        // Under-18 users cannot move themselves to an adult age group or to the adult-only professional/young-adult modes without a guardian (A11). Self-declared age cannot be verified; this only blocks the easy slip.
        boolean wasMinor = !"adult".equals(cur.get("age_group"));
        if (wasMinor && "adult".equals(age) && !guardian(u)) throw new ApiException(HttpStatus.FORBIDDEN, "Changing the age group to adult needs a parent or the server admin to confirm it.");
        int inten = num(b, "intensity", 1, 3, ((Number) cur.get("intensity")).intValue()), scale = num(b, "text_scale", 80, 150, ((Number) cur.get("text_scale")).intValue());
        boolean focus = bool(b, "focus_mode", (Boolean) cur.get("focus_mode")), dn = bool(b, "day_night", (Boolean) cur.get("day_night")), family = bool(b, "family_controls", (Boolean) cur.get("family_controls"));
        jdbc.sql("update experience_prefs set age_group=?, experience_mode=?, theme=?, motion=?, intensity=?, focus_mode=?, text_scale=?, day_night=?, family_controls=?, updated_at=now() where user_id=?")
            .param(age).param(mode).param(theme).param(motion).param(inten).param(focus).param(scale).param(dn).param(family).param(u).update();
        if (!"adult".equals(age)) jdbc.sql("insert into safety_settings(user_id, safe_mode, allow_external_links, allow_group_study) values (?, true, false, false) on conflict (user_id) do update set safe_mode = true, allow_external_links = false, allow_group_study = false, updated_at = now()").param(u).update();
        return experience(j);
    }

    @GetMapping("/learner-profile") public Map<String, Object> profile(@AuthenticationPrincipal Jwt j) {
        var rows = jdbc.sql("select * from learner_profiles where user_id = ?").param(uid(j)).query().listOfRows();
        return rows.isEmpty() ? Map.of() : fix(rows.get(0));
    }

    private static final List<String> TEXT = List.of("grade", "standard", "class_name", "board", "country", "curriculum", "academic_year", "explanation_language", "goals", "notes"), LISTS = List.of("subjects", "languages", "exams", "preferred_activities", "accessibility");
    @PutMapping("/learner-profile") public Map<String, Object> saveProfile(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); jdbc.sql("insert into learner_profiles(user_id) values (?) on conflict do nothing").param(u).update();
        for (String k : TEXT) if (b.containsKey(k)) { Object v = b.get(k); String s = v == null ? null : v.toString().trim(); if (s != null && s.length() > 2000) throw new ApiException(HttpStatus.BAD_REQUEST, k + " is too long"); jdbc.sql("update learner_profiles set " + k + " = ?, updated_at = now() where user_id = ?").param(s == null || s.isEmpty() ? null : s).param(u).update(); }
        for (String k : LISTS) if (b.containsKey(k)) { Object v = b.get(k); if (!(v instanceof List<?> l) || l.size() > 100) throw new ApiException(HttpStatus.BAD_REQUEST, k + " must be a list of at most 100 entries"); jdbc.sql("update learner_profiles set " + k + " = ?::jsonb, updated_at = now() where user_id = ?").param(write(l)).param(u).update(); }
        if (b.containsKey("weekly_study_minutes")) { Object v = b.get("weekly_study_minutes"); Integer n = v == null || v.toString().isBlank() ? null : Integer.valueOf(v.toString()); if (n != null && (n < 0 || n > 10080)) throw new ApiException(HttpStatus.BAD_REQUEST, "weekly_study_minutes must be 0-10080"); jdbc.sql("update learner_profiles set weekly_study_minutes = ?, updated_at = now() where user_id = ?").param(n).param(u).update(); }
        return profile(j);
    }

    @DeleteMapping("/learner-profile") public Map<String, Object> deleteProfile(@AuthenticationPrincipal Jwt j) { jdbc.sql("delete from learner_profiles where user_id = ?").param(uid(j)).update(); return Map.of("deleted", true); }

    /**
     * A linked parent or the server admin enters their own email and password to make this account an adult one.
     * The admin may confirm their own account: they control the server anyway, and would otherwise be locked out.
     */
    @PostMapping("/age-group/confirm") @org.springframework.transaction.annotation.Transactional
    public Map<String, Object> confirmAdult(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); experience(j);
        String email = String.valueOf(b.getOrDefault("email", "")), password = String.valueOf(b.getOrDefault("password", ""));
        if (email.isBlank() || password.isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "Enter the email and password");
        UUID by = auth.verify(email, password, "age-confirm:" + u);
        boolean admin = jdbc.sql("select is_admin from users where id = ?").param(by).query(Boolean.class).single();
        boolean byAdult = "adult".equals(jdbc.sql("select age_group from experience_prefs where user_id = ?").param(by).query(String.class).optional().orElse("adult"));
        boolean parent = !jdbc.sql("select 1 from guardian_links where guardian_id = ? and child_id = ? and status = 'active'").param(by).param(u).query().listOfRows().isEmpty();
        boolean allowed = by.equals(u) ? admin : byAdult && (admin || parent);
        if (!allowed) throw new ApiException(HttpStatus.FORBIDDEN, "Only a parent linked to this account, or the server admin, can confirm this");
        jdbc.sql("update experience_prefs set age_group = 'adult', experience_mode = case when experience_mode in ('child','teen') then 'professional' else experience_mode end, theme = case when experience_mode in ('child','teen') then 'professional' else theme end, text_scale = case when experience_mode = 'child' then 100 else text_scale end, updated_at = now() where user_id = ?").param(u).update();
        jdbc.sql("update safety_settings set safe_mode = false where user_id = ?").param(u).update();
        jdbc.sql("update guardian_links set status = 'revoked', revoked_at = now(), revoked_by = ? where child_id = ? and status = 'active'").param(by).param(u).update();
        jdbc.sql("insert into guardian_audit(child_id, actor_id, action, detail) values (?,?, 'age_confirmed_adult', ?)").param(u).param(by).param(admin ? "Confirmed by the server admin." : "Confirmed by a linked parent.").update();
        return experience(j);
    }

    @GetMapping("/safety") public Map<String, Object> safety(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); jdbc.sql("insert into safety_settings(user_id) values (?) on conflict do nothing").param(u).update();
        var m = new LinkedHashMap<>(jdbc.sql("select safe_mode, guardian_consent, allow_external_links, allow_group_study, session_nudge_minutes from safety_settings where user_id = ?").param(u).query().singleRow());
        boolean minor = !"adult".equals(jdbc.sql("select age_group from experience_prefs where user_id = ?").param(u).query(String.class).optional().orElse("adult"));
        m.put("safe_mode", minor || Boolean.TRUE.equals(m.get("safe_mode"))); m.put("locked", minor); m.put("minor", minor);
        m.put("note", "Age is self-declared and not verified. Safe mode keeps AI to local or no-training providers and keeps companion rules strict. Parent and child accounts are optional for adults.");
        return m;
    }

    @PutMapping("/safety") public Map<String, Object> saveSafety(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var cur = safety(j); boolean minor = Boolean.TRUE.equals(cur.get("minor"));
        boolean safe = minor || bool(b, "safe_mode", (Boolean) cur.get("safe_mode"));
        // Minors cannot loosen links/group settings themselves.
        boolean links = minor ? false : bool(b, "allow_external_links", (Boolean) cur.get("allow_external_links")), groups = minor ? false : bool(b, "allow_group_study", (Boolean) cur.get("allow_group_study"));
        boolean consent = minor ? Boolean.TRUE.equals(cur.get("guardian_consent")) : bool(b, "guardian_consent", (Boolean) cur.get("guardian_consent")); int nudge = num(b, "session_nudge_minutes", 0, 240, ((Number) cur.get("session_nudge_minutes")).intValue());
        jdbc.sql("update safety_settings set safe_mode=?, guardian_consent=?, allow_external_links=?, allow_group_study=?, session_nudge_minutes=?, updated_at=now() where user_id=?").param(safe).param(consent).param(links).param(groups).param(nudge).param(u).update();
        return safety(j);
    }

    private boolean guardian(UUID u) { return jdbc.sql("select coalesce((select guardian_consent from safety_settings where user_id = ?), false)").param(u).query(Boolean.class).single(); }
    private static String pick(Map<String, Object> b, String k, Set<String> ok, String def) { if (!b.containsKey(k)) return def; String v = String.valueOf(b.get(k)); if (!ok.contains(v)) throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown " + k + ": " + v); return v; }
    private static int num(Map<String, Object> b, String k, int lo, int hi, int def) { if (!b.containsKey(k)) return def; int v; try { v = Integer.parseInt(String.valueOf(b.get(k))); } catch (NumberFormatException e) { throw new ApiException(HttpStatus.BAD_REQUEST, k + " must be a number"); } if (v < lo || v > hi) throw new ApiException(HttpStatus.BAD_REQUEST, k + " must be " + lo + "-" + hi); return v; }
    private static boolean bool(Map<String, Object> b, String k, boolean def) { return b.containsKey(k) ? Boolean.TRUE.equals(b.get(k)) : def; }
    private String write(Object o) { try { return json.writeValueAsString(o); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid list"); } }
    private Map<String, Object> fix(Map<String, Object> r) {
        var m = new LinkedHashMap<String, Object>(r); m.remove("user_id");
        for (String k : LISTS) { Object v = m.get(k); if (v != null) try { m.put(k, json.readValue(v.toString(), List.class)); } catch (Exception e) { m.put(k, List.of()); } }
        return m;
    }
}
