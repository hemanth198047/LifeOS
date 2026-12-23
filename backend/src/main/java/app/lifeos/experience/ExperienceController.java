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
 * Age is not asked for or used (ADR-044). Safe mode is a switch the user chooses.
 */
@RestController
@RequestMapping("/api/v1/me")
public class ExperienceController {
    static final Set<String> MODES = Set.of("child", "teen", "young_adult", "professional", "lifelong");
    static final Set<String> THEMES = Set.of("sunrise", "ocean", "forest", "space", "adventure", "creative", "scholar", "calm", "professional", "minimalist");
    static final Set<String> MOTION = Set.of("auto", "full", "reduced", "off");
    private final JdbcClient jdbc; private final ObjectMapper json;
    public ExperienceController(JdbcClient jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }

    static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    /** Safe mode is a switch the user chooses; age is not asked for or used. */
    public static boolean safeMode(JdbcClient jdbc, UUID user) {
        return jdbc.sql("select coalesce((select safe_mode from safety_settings where user_id = ?), false)").param(user).query(Boolean.class).single();
    }

    @GetMapping("/experience") public Map<String, Object> experience(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); jdbc.sql("insert into experience_prefs(user_id) values (?) on conflict do nothing").param(u).update();
        var m = new LinkedHashMap<>(jdbc.sql("select age_group, experience_mode, theme, motion, intensity, focus_mode, text_scale, day_night from experience_prefs where user_id = ?").param(u).query().singleRow());
        m.put("options", Map.of("modes", MODES, "themes", THEMES, "motion", MOTION)); return m;
    }

    @PutMapping("/experience") public Map<String, Object> saveExperience(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); experience(j); var cur = jdbc.sql("select * from experience_prefs where user_id = ?").param(u).query().singleRow();
        String mode = pick(b, "experience_mode", MODES, (String) cur.get("experience_mode")), theme = pick(b, "theme", THEMES, (String) cur.get("theme")), motion = pick(b, "motion", MOTION, (String) cur.get("motion"));
        int inten = num(b, "intensity", 1, 3, ((Number) cur.get("intensity")).intValue()), scale = num(b, "text_scale", 80, 150, ((Number) cur.get("text_scale")).intValue());
        boolean focus = bool(b, "focus_mode", (Boolean) cur.get("focus_mode")), dn = bool(b, "day_night", (Boolean) cur.get("day_night"));
        jdbc.sql("update experience_prefs set experience_mode=?, theme=?, motion=?, intensity=?, focus_mode=?, text_scale=?, day_night=?, updated_at=now() where user_id=?")
            .param(mode).param(theme).param(motion).param(inten).param(focus).param(scale).param(dn).param(u).update();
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

    @GetMapping("/safety") public Map<String, Object> safety(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); jdbc.sql("insert into safety_settings(user_id) values (?) on conflict do nothing").param(u).update();
        var m = new LinkedHashMap<>(jdbc.sql("select safe_mode, allow_external_links, allow_group_study, session_nudge_minutes from safety_settings where user_id = ?").param(u).query().singleRow());
        m.put("note", "Safe mode keeps AI to local or no-training providers and keeps companion rules strict.");
        return m;
    }

    @PutMapping("/safety") public Map<String, Object> saveSafety(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var cur = safety(j);
        boolean safe = bool(b, "safe_mode", (Boolean) cur.get("safe_mode"));
        boolean links = bool(b, "allow_external_links", (Boolean) cur.get("allow_external_links")), groups = bool(b, "allow_group_study", (Boolean) cur.get("allow_group_study"));
        int nudge = num(b, "session_nudge_minutes", 0, 240, ((Number) cur.get("session_nudge_minutes")).intValue());
        jdbc.sql("update safety_settings set safe_mode=?, allow_external_links=?, allow_group_study=?, session_nudge_minutes=?, updated_at=now() where user_id=?").param(safe).param(links).param(groups).param(nudge).param(u).update();
        return safety(j);
    }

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
