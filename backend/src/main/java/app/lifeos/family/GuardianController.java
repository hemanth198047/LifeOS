package app.lifeos.family;

import app.lifeos.common.ApiException;
import app.lifeos.experience.ExperienceController;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * ALIVE A11: optional guardian link. Both sides see exactly what is shared. Guardians get ceilings and a weekly summary; they never get
 * messages, journals, notes, room chat or AI conversations because no endpoint here reads them. Consent is self-declared, not verified.
 */
@RestController
@RequestMapping("/api/v1")
public class GuardianController {
    static final String DISCLOSURE_VERSION = "2026-12-a11-1";
    static final List<String> SEES = List.of("Weekly totals: minutes of focus time, number of study-plan items done, topics practised and mastered (counts only), minutes of games (only the parts the child shares).", "The limits the guardian has set and when they were changed.");
    static final List<String> NEVER = List.of("Messages, room chat, notes, journal entries, or AI conversations.", "Which questions were answered wrongly, day-by-day activity, or any ranking or comparison with other children.", "Passwords, email contents, or location.");
    private static final SecureRandom RNG = new SecureRandom();
    private final JdbcClient jdbc;
    public GuardianController(JdbcClient jdbc) { this.jdbc = jdbc; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }
    private static String code() { String al = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; var sb = new StringBuilder(); for (int i = 0; i < 8; i++) sb.append(al.charAt(RNG.nextInt(al.length()))); return sb.toString(); }
    private String ageGroup(UUID u) { var r = jdbc.sql("select age_group from experience_prefs where user_id = ?").param(u).query().listOfRows(); return r.isEmpty() ? "adult" : r.get(0).get("age_group").toString(); }
    private boolean minor(UUID u) { return !ageGroup(u).equals("adult"); }
    private void audit(UUID child, UUID actor, String action, String detail) { jdbc.sql("insert into guardian_audit(child_id, actor_id, action, detail) values (?,?,?,?)").param(child).param(actor).param(action).param(detail).update(); }
    private Map<String, Object> link(UUID guardian, UUID child) { var r = jdbc.sql("select * from guardian_links where guardian_id = ? and child_id = ? and status = 'active'").param(guardian).param(child).query().listOfRows(); if (r.isEmpty()) throw nf(); return r.get(0); }
    private static String first(String n) { return n.trim().split("\\s+")[0]; }

    // ---------- linking ----------
    @PostMapping("/me/guardian/invite")
    public Map<String, Object> invite(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); String role = minor(u) ? "child" : "guardian";
        if (jdbc.sql("select count(*) from guardian_invites where creator_id = ? and expires_at > now()").param(u).query(Long.class).single() >= 3) throw bad("You already have 3 open invites. Use or wait for one to expire.");
        String c = code(); jdbc.sql("insert into guardian_invites(code, creator_id, creator_role, expires_at) values (?,?,?, now() + interval '3 days')").param(c).param(u).param(role).update();
        return Map.of("code", c, "you_are", role, "expires_in_days", 3, "tell_the_other_person", role.equals("guardian") ? "Give this code to the child's account. They will see what you can and cannot see before they agree." : "Give this code to your parent or guardian. They will see what they can and cannot see before they agree.", "disclosure", disclosure());
    }
    private Map<String, Object> disclosure() { return Map.of("version", DISCLOSURE_VERSION, "guardian_can_see", SEES, "guardian_never_sees", NEVER, "guardian_can_set", List.of("Whether AI helpers, games, study rooms, link sharing and resource search are available", "A daily AI request limit and a daily games limit (never higher than the app's own limits for children)", "Which people the child may study with (approved contacts)"), "fixed_rules", List.of("Paid AI is never used for children.", "Children's room chat hides emails and phone numbers.", "Nothing here is verified parental consent. It only records that both people agreed."), "teen_note", "A teenager can change what is shared and can remove the link. A child under 13 cannot remove it alone."); }
    @PostMapping("/me/guardian/accept")
    public Map<String, Object> accept(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); String c = b.get("code") == null ? "" : b.get("code").toString().toUpperCase().replaceAll("[^A-Z0-9]", "");
        if (!Boolean.TRUE.equals(b.get("acknowledged"))) throw bad("Please read what is shared and confirm (acknowledged: true).");
        var inv = jdbc.sql("select * from guardian_invites where code = ? and expires_at > now()").param(c).query().listOfRows(); if (inv.isEmpty()) throw nf(); var i = inv.get(0); UUID creator = (UUID) i.get("creator_id"); String role = i.get("creator_role").toString();
        if (creator.equals(u)) throw bad("You cannot accept your own invite");
        UUID guardian = role.equals("guardian") ? creator : u, child = role.equals("guardian") ? u : creator;
        if (minor(guardian)) throw bad("A guardian must have an adult account"); if (!minor(child)) throw bad("Guardian links are for child and teen accounts");
        if (jdbc.sql("select count(*) from guardian_links where child_id = ? and status = 'active'").param(child).query(Long.class).single() >= 4) throw bad("This child already has 4 guardians");
        if (jdbc.sql("select count(*) from guardian_links where guardian_id = ? and status = 'active'").param(guardian).query(Long.class).single() >= 10) throw bad("A guardian can link up to 10 children");
        if (!jdbc.sql("select 1 from guardian_links where guardian_id = ? and child_id = ? and status = 'active'").param(guardian).param(child).query().listOfRows().isEmpty()) throw new ApiException(HttpStatus.CONFLICT, "Already linked");
        jdbc.sql("insert into guardian_links(guardian_id, child_id, disclosure_version) values (?,?,?)").param(guardian).param(child).param(DISCLOSURE_VERSION).update();
        jdbc.sql("insert into guardian_settings(child_id) values (?) on conflict do nothing").param(child).update(); jdbc.sql("delete from guardian_invites where code = ?").param(c).update();
        audit(child, u, "linked", "A guardian link was created."); return Map.of("ok", true, "role", u.equals(guardian) ? "guardian" : "child", "child_id", child);
    }
    @GetMapping("/me/guardian/overview")
    public Map<String, Object> overview(@AuthenticationPrincipal Jwt j) {
        UUID u = uid(j); var out = new LinkedHashMap<String, Object>(); out.put("age_group", ageGroup(u)); out.put("disclosure", disclosure());
        var gs = jdbc.sql("select l.id, l.guardian_id, split_part(g.display_name,' ',1) as name, l.created_at, l.share_progress, l.share_plan, l.share_games from guardian_links l join users g on g.id = l.guardian_id where l.child_id = ? and l.status = 'active' order by l.created_at").param(u).query().listOfRows();
        var l = Guardian.of(jdbc, u); var lim = new LinkedHashMap<String, Object>(); lim.put("linked", l.linked()); lim.put("ai_allowed", l.aiAllowed()); lim.put("ai_daily_requests", l.aiDailyRequests()); lim.put("games_allowed", l.gamesAllowed()); lim.put("games_daily_minutes", l.gamesDailyMinutes()); lim.put("rooms_allowed", l.roomsAllowed()); lim.put("contacts_only", l.contactsOnly()); lim.put("links_allowed", l.linksAllowed()); lim.put("resource_search_allowed", l.resourceSearchAllowed());
        out.put("as_child", Map.of("guardians", gs, "limits", lim, "can_unlink", ageGroup(u).equals("teen"), "log", jdbc.sql("select action, detail, created_at from guardian_audit where child_id = ? order by created_at desc limit 20").param(u).query().listOfRows()));
        out.put("as_guardian", Map.of("children", jdbc.sql("select c.id, split_part(c.display_name,' ',1) as name, ep.age_group, l.id as link_id from guardian_links l join users c on c.id = l.child_id left join experience_prefs ep on ep.user_id = c.id where l.guardian_id = ? and l.status = 'active' order by c.display_name").param(u).query().listOfRows()));
        return out;
    }
    @DeleteMapping("/me/guardian/links/{id}")
    public Map<String, Object> unlink(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = uid(j); var r = jdbc.sql("select * from guardian_links where id = ? and status = 'active' and (guardian_id = ? or child_id = ?)").param(id).param(u).param(u).query().listOfRows(); if (r.isEmpty()) throw nf(); var x = r.get(0); UUID child = (UUID) x.get("child_id");
        if (u.equals(child) && !ageGroup(u).equals("teen")) throw new ApiException(HttpStatus.FORBIDDEN, "A child under 13 cannot remove the link alone. Ask your guardian to do it.");
        jdbc.sql("update guardian_links set status = 'revoked', revoked_at = now(), revoked_by = ? where id = ?").param(u).param(id).update(); audit(child, u, "unlinked", u.equals(child) ? "The child removed the link." : "A guardian removed the link."); return Map.of("ok", true);
    }
    @PutMapping("/me/guardian/sharing")
    public Map<String, Object> sharing(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); if (!ageGroup(u).equals("teen")) throw new ApiException(HttpStatus.FORBIDDEN, u != null && ageGroup(u).equals("under13") ? "For children under 13, guardians see the full weekly summary described above." : "Only teen accounts can change sharing.");
        for (String k : List.of("progress", "plan", "games")) if (b.containsKey(k)) jdbc.sql("update guardian_links set share_" + k + " = ? where child_id = ? and status = 'active'").param(Boolean.TRUE.equals(b.get(k))).param(u).update();
        audit(u, u, "sharing_changed", b.toString()); return Map.of("ok", true);
    }

    // ---------- guardian: settings, summary, contacts ----------
    private UUID childOf(UUID guardian, UUID child) { link(guardian, child); return child; }
    @GetMapping("/me/guardian/children/{cid}/settings")
    public Map<String, Object> getSettings(@AuthenticationPrincipal Jwt j, @PathVariable UUID cid) { childOf(uid(j), cid); return jdbc.sql("select ai_allowed, ai_daily_requests, games_allowed, games_daily_minutes, rooms_allowed, contacts_only, links_allowed, resource_search_allowed, weekly_summary from guardian_settings where child_id = ?").param(cid).query().singleRow(); }
    @PutMapping("/me/guardian/children/{cid}/settings")
    public Map<String, Object> putSettings(@AuthenticationPrincipal Jwt j, @PathVariable UUID cid, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); childOf(u, cid); var changed = new ArrayList<String>();
        for (String k : List.of("ai_allowed", "games_allowed", "rooms_allowed", "contacts_only", "links_allowed", "resource_search_allowed", "weekly_summary")) if (b.containsKey(k)) { if (!(b.get(k) instanceof Boolean v)) throw bad(k + " must be true or false"); jdbc.sql("update guardian_settings set " + k + " = ?, updated_by = ?, updated_at = now() where child_id = ?").param(v).param(u).param(cid).update(); changed.add(k + "=" + v); }
        for (var e : Map.of("ai_daily_requests", new int[]{1, 200}, "games_daily_minutes", new int[]{5, 240}).entrySet()) { String k = e.getKey(); if (!b.containsKey(k)) continue; Integer v = null; if (b.get(k) != null) { try { v = Integer.parseInt(b.get(k).toString()); } catch (NumberFormatException ex) { throw bad(k + " must be a number or null"); } if (v < e.getValue()[0] || v > e.getValue()[1]) throw bad(k + " must be " + e.getValue()[0] + " to " + e.getValue()[1]); }
            jdbc.sql("update guardian_settings set " + k + " = ?, updated_by = ?, updated_at = now() where child_id = ?").param(v).param(u).param(cid).update(); changed.add(k + "=" + v); }
        if (!changed.isEmpty()) audit(cid, u, "limits_changed", String.join(", ", changed)); return getSettings(j, cid);
    }
    @GetMapping("/me/guardian/children/{cid}/summary")
    public Map<String, Object> summary(@AuthenticationPrincipal Jwt j, @PathVariable UUID cid) {
        UUID u = uid(j); var l = link(u, cid); LocalDate to = LocalDate.now(), from = to.minusDays(6); Timestamp since = Timestamp.valueOf(from.atStartOfDay()); var out = new LinkedHashMap<String, Object>(); out.put("name", jdbc.sql("select split_part(display_name,' ',1) from users where id = ?").param(cid).query(String.class).single()); out.put("period", "last 7 days"); var hidden = new ArrayList<String>();
        if ((boolean) l.get("share_progress")) { out.put("focus_minutes", jdbc.sql("select coalesce(sum(extract(epoch from (ended_at - started_at))/60),0)::int from focus_sessions where user_id = ? and status = 'completed' and started_at >= ?").param(cid).param(since).query(Integer.class).single());
            out.put("topics_practised", jdbc.sql("select count(*) from skill_mastery where user_id = ? and last_practiced >= ?").param(cid).param(since).query(Long.class).single()); out.put("topics_mastered_total", jdbc.sql("select count(*) from skill_mastery where user_id = ? and mastery >= 0.8").param(cid).query(Long.class).single()); } else hidden.add("progress");
        if ((boolean) l.get("share_plan")) { var p = jdbc.sql("select count(*) filter (where i.status = 'done') as done, count(*) as total from study_plan_items i join study_plans p on p.id = i.plan_id where p.user_id = ? and i.item_date between ? and ?").param(cid).param(java.sql.Date.valueOf(from)).param(java.sql.Date.valueOf(to)).query().singleRow(); out.put("plan_items_done", p.get("done")); out.put("plan_items_planned", p.get("total")); } else hidden.add("study plan");
        if ((boolean) l.get("share_games")) out.put("game_minutes", jdbc.sql("select coalesce(sum(least(coalesce(seconds,0), 1800)),0)/60 from game_sessions where user_id = ? and finished_at >= ?").param(cid).param(since).query(Long.class).single()); else hidden.add("games");
        out.put("not_shared_by_child", hidden); out.put("note", "Totals only. This is not a ranking and not a grade. Talk with your child about how it is going rather than judging from numbers.");
        out.put("never_shown", NEVER); return out;
    }
    @PostMapping("/me/contact-code")
    public Map<String, Object> contactCode(@AuthenticationPrincipal Jwt j) { UUID u = uid(j); String c = code(); jdbc.sql("delete from contact_codes where user_id = ?").param(u).update(); jdbc.sql("insert into contact_codes(code, user_id, expires_at) values (?,?, now() + interval '3 days')").param(c).param(u).update(); return Map.of("code", c, "expires_in_days", 3, "note", "Give this code to the child's guardian so they can approve you as someone the child may study with. It only identifies your account to them; they see your first name."); }
    @PostMapping("/me/guardian/children/{cid}/contacts") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> addContact(@AuthenticationPrincipal Jwt j, @PathVariable UUID cid, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); childOf(u, cid); String c = b.get("code") == null ? "" : b.get("code").toString().toUpperCase().replaceAll("[^A-Z0-9]", ""); var r = jdbc.sql("select user_id from contact_codes where code = ? and expires_at > now()").param(c).query().listOfRows(); if (r.isEmpty()) throw nf();
        UUID contact = (UUID) r.get(0).get("user_id"); if (contact.equals(cid)) throw bad("That is the child's own code"); if (jdbc.sql("select count(*) from approved_contacts where child_id = ?").param(cid).query(Long.class).single() >= 30) throw bad("Up to 30 approved contacts");
        jdbc.sql("insert into approved_contacts(child_id, contact_id, added_by) values (?,?,?) on conflict do nothing").param(cid).param(contact).param(u).update(); jdbc.sql("delete from contact_codes where code = ?").param(c).update();
        String name = jdbc.sql("select split_part(display_name,' ',1) from users where id = ?").param(contact).query(String.class).single(); audit(cid, u, "contact_added", name); return Map.of("ok", true, "name", name);
    }
    @GetMapping("/me/guardian/children/{cid}/contacts")
    public List<Map<String, Object>> contacts(@AuthenticationPrincipal Jwt j, @PathVariable UUID cid) { childOf(uid(j), cid); return jdbc.sql("select a.contact_id as id, split_part(u.display_name,' ',1) as name, a.created_at from approved_contacts a join users u on u.id = a.contact_id where a.child_id = ? order by a.created_at").param(cid).query().listOfRows(); }
    @DeleteMapping("/me/guardian/children/{cid}/contacts/{contact}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeContact(@AuthenticationPrincipal Jwt j, @PathVariable UUID cid, @PathVariable UUID contact) { UUID u = uid(j); childOf(u, cid); if (jdbc.sql("delete from approved_contacts where child_id = ? and contact_id = ?").param(cid).param(contact).update() > 0) audit(cid, u, "contact_removed", "A contact was removed."); }
}
