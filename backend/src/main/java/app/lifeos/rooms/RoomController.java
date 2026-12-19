package app.lifeos.rooms;

import app.lifeos.ai.AiGateway;
import app.lifeos.ai.LlmClient;
import app.lifeos.ai.SafetyPolicy;
import app.lifeos.common.ApiException;
import app.lifeos.experience.ExperienceController;
import app.lifeos.workspace.WorkspaceService;
import java.net.URI;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * ALIVE A10: study rooms. Rooms are private (invite code), membership is the only access rule, nothing is public.
 * Children join only with owner approval; adults joining a room that has a child also need approval. Transport is polling.
 * Learner profiles are never read here, so one member's private learning data cannot reach another.
 */
@RestController
@RequestMapping("/api/v1")
public class RoomController {
    static final Set<String> KINDS = Set.of("individual", "ai_costudent", "ai_teacher", "revision", "exam", "group", "focus", "discussion", "problem");
    static final Set<String> SOLO = Set.of("individual", "ai_costudent", "ai_teacher");
    static final Set<String> COLORS = Set.of("yellow", "blue", "green", "pink");
    static final Set<String> REASONS = Set.of("bullying", "unsafe", "personal_info", "spam", "inappropriate", "other");
    static final Set<String> AI_ACTIONS = Set.of("introduce", "objectives", "discussion_questions", "hint", "explain", "exercise", "clarify", "summarise", "unresolved", "followup");
    private static final SecureRandom RNG = new SecureRandom();
    private final JdbcClient jdbc; private final AiGateway gateway; private final WorkspaceService workspaces;
    public RoomController(JdbcClient jdbc, AiGateway gateway, WorkspaceService workspaces) { this.jdbc = jdbc; this.gateway = gateway; this.workspaces = workspaces; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }
    private static ApiException forbidden(String m) { return new ApiException(HttpStatus.FORBIDDEN, m); }
    private static String str(Object o, int max, String f) { if (o == null) return null; String s = o.toString().trim(); if (s.isEmpty()) return null; if (s.length() > max) throw bad(f + " is too long (max " + max + ")"); return s; }

    // ---------- access helpers ----------
    record Me(Map<String, Object> room, String role, String status) {
        boolean mod() { return role.equals("owner") || role.equals("moderator"); }
        UUID id() { return (UUID) room.get("id"); }
    }
    /** The caller's active or muted membership, or 404 (non-members cannot tell a room exists). */
    private Me member(UUID u, UUID room) {
        var r = jdbc.sql("select r.*, m.role as my_role, m.status as my_status from study_rooms r join room_members m on m.room_id = r.id where r.id = ? and m.user_id = ? and m.status in ('active','muted','pending')").param(room).param(u).query().listOfRows();
        if (r.isEmpty()) throw nf(); var x = r.get(0); return new Me(x, x.get("my_role").toString(), x.get("my_status").toString());
    }
    private Me active(UUID u, UUID room) { var m = member(u, room); if (m.status().equals("pending")) throw forbidden("The room owner has not approved you yet"); return m; }
    private boolean isMinor(UUID u) { return ExperienceController.safeMode(jdbc, u); }
    private Map<UUID, String> names(UUID room) {
        var out = new LinkedHashMap<UUID, String>();
        for (var r : jdbc.sql("select u.id, u.display_name from room_members m join users u on u.id = m.user_id where m.room_id = ?").param(room).query().listOfRows()) {
            UUID id = (UUID) r.get("id"); String n = r.get("display_name").toString().trim(); out.put(id, isMinor(id) ? n.split("\\s+")[0] : n);
        }
        return out;
    }
    private boolean blocked(UUID a, UUID b) { return !jdbc.sql("select 1 from user_blocks where (blocker_id = ? and blocked_id = ?) or (blocker_id = ? and blocked_id = ?)").param(a).param(b).param(b).param(a).query().listOfRows().isEmpty(); }
    private static String code() { String al = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; var sb = new StringBuilder(); for (int i = 0; i < 10; i++) sb.append(al.charAt(RNG.nextInt(al.length()))); return sb.toString(); }

    // ---------- rooms ----------
    @PostMapping("/me/rooms") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); if (!app.lifeos.family.Guardian.of(jdbc, u).roomsAllowed()) throw app.lifeos.family.Guardian.blocked("study rooms"); String name = str(b.get("name"), 80, "name"); if (name == null) throw bad("name is required");
        String kind = b.get("kind") == null ? "group" : b.get("kind").toString(); if (!KINDS.contains(kind)) throw bad("Unknown room kind");
        if (jdbc.sql("select count(*) from study_rooms where owner_id = ? and status = 'open'").param(u).query(Long.class).single() >= 20) throw bad("You already have 20 open rooms. Close one first.");
        int max = SOLO.contains(kind) ? 1 : 8; if (b.get("max_members") != null && !SOLO.contains(kind)) { try { max = Integer.parseInt(b.get("max_members").toString()); } catch (NumberFormatException e) { throw bad("max_members must be a number"); } if (max < 2 || max > 12) throw bad("max_members must be 2 to 12"); }
        boolean minor = isMinor(u); if (minor) max = Math.min(max, 6);
        Timestamp starts = null; if (b.get("starts_at") != null) { try { starts = Timestamp.from(Instant.parse(b.get("starts_at").toString())); } catch (Exception e) { throw bad("starts_at must be an ISO time such as 2026-12-24T10:00:00Z"); } }
        UUID node = null; if (b.get("node_id") != null) { node = UUID.fromString(b.get("node_id").toString()); if (jdbc.sql("select 1 from curriculum_nodes n join curricula c on c.id = n.curriculum_id where n.id = ? and (c.owner_id is null or c.owner_id = ?)").param(node).param(u).query().listOfRows().isEmpty()) throw nf(); }
        UUID id = jdbc.sql("insert into study_rooms(owner_id, name, kind, topic, objective, node_id, join_code, silent, ai_enabled, max_members, starts_at) values (?,?,?,?,?,?,?,?,?,?,?) returning id")
            .param(u).param(name).param(kind).param(str(b.get("topic"), 200, "topic")).param(str(b.get("objective"), 500, "objective")).param(node).param(code()).param(Boolean.TRUE.equals(b.get("silent")) || kind.equals("focus") && Boolean.TRUE.equals(b.get("silent"))).param(!Boolean.FALSE.equals(b.get("ai_enabled"))).param(max).param(starts).query(UUID.class).single();
        jdbc.sql("insert into room_members(room_id, user_id, role) values (?,?, 'owner')").param(id).param(u).update(); jdbc.sql("insert into room_notes(room_id) values (?)").param(id).update();
        return detail(u, id);
    }
    @GetMapping("/me/rooms")
    public List<Map<String, Object>> mine(@AuthenticationPrincipal Jwt j) {
        return jdbc.sql("select r.id, r.name, r.kind, r.topic, r.status, r.starts_at, r.silent, m.role, m.status as my_status, (select count(*) from room_members x where x.room_id = r.id and x.status in ('active','muted')) as members from study_rooms r join room_members m on m.room_id = r.id where m.user_id = ? and m.status in ('active','muted','pending') order by r.status, r.created_at desc limit 100").param(uid(j)).query().listOfRows();
    }
    @PostMapping("/me/rooms/join")
    public Map<String, Object> join(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); var gl = app.lifeos.family.Guardian.of(jdbc, u); if (!gl.roomsAllowed()) throw app.lifeos.family.Guardian.blocked("study rooms"); String code = str(b.get("code"), 20, "code"); if (code == null) throw bad("code is required"); code = code.toUpperCase().replaceAll("[^A-Z0-9]", "");
        var rs = jdbc.sql("select * from study_rooms where join_code = ? and status = 'open'").param(code).query().listOfRows(); if (rs.isEmpty()) throw nf(); var room = rs.get(0); UUID id = (UUID) room.get("id"), owner = (UUID) room.get("owner_id");
        if (SOLO.contains(room.get("kind").toString()) || blocked(u, owner)) throw nf();
        if (gl.contactsOnly() && !app.lifeos.family.Guardian.isContact(jdbc, u, owner)) throw new ApiException(HttpStatus.FORBIDDEN, "Your guardian only lets you study with people they approved. Ask them to approve this person.");
        var ex = jdbc.sql("select status from room_members where room_id = ? and user_id = ?").param(id).param(u).query().listOfRows();
        if (!ex.isEmpty()) { String s = ex.get(0).get("status").toString(); if (s.equals("removed")) throw nf(); if (!s.equals("left")) return Map.of("id", id, "status", s); }
        long n = jdbc.sql("select count(*) from room_members where room_id = ? and status in ('active','muted')").param(id).query(Long.class).single(); if (n >= (int) room.get("max_members")) throw new ApiException(HttpStatus.CONFLICT, "This room is full");
        for (var m : jdbc.sql("select user_id from room_members where room_id = ? and status in ('active','muted','pending')").param(id).query().listOfRows()) if (blocked(u, (UUID) m.get("user_id"))) throw nf();
        boolean minor = isMinor(u), roomHasMinor = jdbc.sql("select user_id from room_members where room_id = ? and status in ('active','muted')").param(id).query().listOfRows().stream().anyMatch(r -> isMinor((UUID) r.get("user_id")));
        String status = minor || roomHasMinor ? "pending" : "active";
        jdbc.sql("insert into room_members(room_id, user_id, role, status) values (?,?, 'member', ?) on conflict (room_id, user_id) do update set status = excluded.status, joined_at = now()").param(id).param(u).param(status).update();
        if (status.equals("active")) system(id, names(id).get(u) + " joined.");
        return Map.of("id", id, "status", status, "message", status.equals("pending") ? "The room owner needs to approve you before you can see the room." : "Joined.");
    }
    private void system(UUID room, String text) { jdbc.sql("insert into room_messages(room_id, kind, body) values (?, 'system', ?)").param(room).param(text).update(); }
    private Map<String, Object> detail(UUID u, UUID id) {
        Me me = member(u, id); var r = new LinkedHashMap<String, Object>(); var x = me.room();
        if (me.status().equals("pending")) return Map.of("id", id, "name", x.get("name"), "my_status", "pending", "message", "Waiting for the owner to approve you.");
        for (String k : List.of("id", "name", "kind", "topic", "objective", "node_id", "silent", "ai_enabled", "max_members", "starts_at", "status", "turns_on")) r.put(k, x.get(k));
        r.put("my_role", me.role()); r.put("my_status", me.status()); if (me.mod()) r.put("join_code", x.get("join_code"));
        var nm = names(id); var ms = new ArrayList<Map<String, Object>>();
        for (var m : jdbc.sql("select user_id, role, status from room_members where room_id = ? and status in ('active','muted','pending') order by joined_at").param(id).query().listOfRows()) {
            String st = m.get("status").toString(); if (st.equals("pending") && !me.mod()) continue; UUID mu = (UUID) m.get("user_id");
            ms.add(Map.of("user_id", mu, "name", nm.get(mu), "role", m.get("role"), "status", st, "is_me", mu.equals(u)));
        }
        r.put("members", ms);
        if (x.get("timer_started_at") != null) { long el = (Instant.now().getEpochSecond() - ((Timestamp) x.get("timer_started_at")).toInstant().getEpochSecond()); long left = Math.max(0, (int) x.get("timer_minutes") * 60L - el); r.put("timer", Map.of("kind", x.get("timer_kind"), "minutes", x.get("timer_minutes"), "seconds_left", left, "running", left > 0)); }
        if ((boolean) x.get("turns_on") && x.get("turn_order") != null) { try { UUID[] ord = (UUID[]) ((java.sql.Array) x.get("turn_order")).getArray(); if (ord.length > 0) { UUID cur = ord[(int) x.get("turn_index") % ord.length]; r.put("current_speaker", nm.getOrDefault(cur, "someone")); r.put("current_speaker_is_me", cur.equals(u)); } } catch (Exception ignored) { /* turns optional */ } }
        return r;
    }
    @GetMapping("/me/rooms/{id}") public Map<String, Object> get(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { return detail(uid(j), id); }
    @PatchMapping("/me/rooms/{id}")
    public Map<String, Object> patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); if (!me.mod()) throw forbidden("Only the owner or a moderator can change the room");
        if (b.containsKey("name")) { String n = str(b.get("name"), 80, "name"); if (n == null) throw bad("name cannot be empty"); jdbc.sql("update study_rooms set name = ? where id = ?").param(n).param(id).update(); }
        if (b.containsKey("topic")) jdbc.sql("update study_rooms set topic = ? where id = ?").param(str(b.get("topic"), 200, "topic")).param(id).update();
        if (b.containsKey("objective")) jdbc.sql("update study_rooms set objective = ? where id = ?").param(str(b.get("objective"), 500, "objective")).param(id).update();
        if (b.containsKey("silent")) jdbc.sql("update study_rooms set silent = ? where id = ?").param(Boolean.TRUE.equals(b.get("silent"))).param(id).update();
        if (b.containsKey("ai_enabled")) jdbc.sql("update study_rooms set ai_enabled = ? where id = ?").param(!Boolean.FALSE.equals(b.get("ai_enabled"))).param(id).update();
        if (b.containsKey("status")) { if (!me.role().equals("owner")) throw forbidden("Only the owner can close or reopen a room"); String s = String.valueOf(b.get("status")); if (!Set.of("open", "closed").contains(s)) throw bad("status must be open or closed"); jdbc.sql("update study_rooms set status = ?, closed_at = case when ? = 'closed' then now() else null end where id = ?").param(s).param(s).param(id).update(); }
        if (b.get("new_code") != null && Boolean.TRUE.equals(b.get("new_code"))) jdbc.sql("update study_rooms set join_code = ? where id = ?").param(code()).param(id).update();
        return detail(u, id);
    }
    @DeleteMapping("/me/rooms/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { if (jdbc.sql("delete from study_rooms where id = ? and owner_id = ?").param(id).param(uid(j)).update() == 0) throw nf(); }
    @PostMapping("/me/rooms/{id}/leave") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { UUID u = uid(j); Me me = member(u, id); if (me.role().equals("owner")) throw bad("The owner cannot leave. Close the room instead."); jdbc.sql("update room_members set status = 'left' where room_id = ? and user_id = ?").param(id).param(u).update(); }
    @PostMapping("/me/rooms/{id}/members/{target}")
    public Map<String, Object> moderate(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @PathVariable UUID target, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); if (!me.mod()) throw forbidden("Only the owner or a moderator can do that");
        var t = jdbc.sql("select role, status from room_members where room_id = ? and user_id = ?").param(id).param(target).query().listOfRows(); if (t.isEmpty()) throw nf(); String trole = t.get(0).get("role").toString();
        if (trole.equals("owner") || target.equals(u)) throw bad("That member cannot be changed"); if (trole.equals("moderator") && !me.role().equals("owner")) throw forbidden("Only the owner can change a moderator");
        String action = String.valueOf(b.get("action"));
        switch (action) {
            case "approve" -> { if (app.lifeos.family.Guardian.of(jdbc, u).contactsOnly() && !app.lifeos.family.Guardian.isContact(jdbc, u, target)) throw forbidden("Your guardian only lets you study with people they approved."); jdbc.sql("update room_members set status = 'active' where room_id = ? and user_id = ? and status = 'pending'").param(id).param(target).update(); }
            case "mute" -> jdbc.sql("update room_members set status = 'muted' where room_id = ? and user_id = ? and status = 'active'").param(id).param(target).update();
            case "unmute" -> jdbc.sql("update room_members set status = 'active' where room_id = ? and user_id = ? and status = 'muted'").param(id).param(target).update();
            case "remove" -> jdbc.sql("update room_members set status = 'removed' where room_id = ? and user_id = ?").param(id).param(target).update();
            case "promote", "demote" -> { if (!me.role().equals("owner")) throw forbidden("Only the owner can change roles"); jdbc.sql("update room_members set role = ? where room_id = ? and user_id = ? and status in ('active','muted')").param(action.equals("promote") ? "moderator" : "member").param(id).param(target).update(); }
            default -> throw bad("action must be approve, mute, unmute, remove, promote or demote");
        }
        return detail(u, id);
    }

    // ---------- chat ----------
    private Map<String, Object> msgView(Map<String, Object> m, Map<UUID, String> nm) { var r = new LinkedHashMap<String, Object>(); r.put("id", m.get("id")); r.put("kind", m.get("kind")); r.put("body", m.get("body")); r.put("at", m.get("created_at")); UUID mu = (UUID) m.get("user_id"); r.put("user_id", mu); r.put("author", m.get("kind").equals("ai") ? "AI facilitator" : mu == null ? "Room" : nm.getOrDefault(mu, "Former member")); return r; }
    @GetMapping("/me/rooms/{id}/messages")
    public Map<String, Object> messages(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestParam(required = false) String after) {
        UUID u = uid(j); active(u, id); Timestamp a = null; if (after != null) { try { a = Timestamp.from(Instant.parse(after)); } catch (Exception e) { throw bad("after must be an ISO time"); } }
        var nm = names(id); var rows = jdbc.sql("select m.id, m.user_id, m.kind, m.body, m.created_at from room_messages m where m.room_id = :r and not m.deleted and (:a::timestamptz is null or m.created_at > :a) and not exists (select 1 from user_blocks b where b.blocker_id = :u and b.blocked_id = m.user_id) order by m.created_at desc limit 100").param("r", id).param("a", a).param("u", u).query().listOfRows();
        Collections.reverse(rows); return Map.of("messages", rows.stream().map(m -> msgView(m, nm)).toList());
    }
    @PostMapping("/me/rooms/{id}/messages") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> post(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); if (me.room().get("status").equals("closed")) throw bad("This room is closed");
        if (me.status().equals("muted")) throw forbidden("A moderator has muted you in this room"); if ((boolean) me.room().get("silent") && !me.mod()) throw forbidden("This is a silent study room. Chat is off.");
        String body = str(b.get("body"), 1000, "message"); if (body == null) throw bad("message is empty"); String kind = "question".equals(b.get("kind")) ? "question" : "user";
        if (jdbc.sql("select count(*) from room_messages where room_id = ? and user_id = ? and created_at > now() - interval '60 seconds'").param(id).param(u).query(Long.class).single() >= 20) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Slow down a little. Try again in a minute.");
        boolean minor = isMinor(u); String support = null;
        if (minor) { body = SafetyPolicy.scrub(body); var k = SafetyPolicy.classify(body); if (k != SafetyPolicy.Kind.NONE) support = SafetyPolicy.crisisReply(k, "friend"); }
        UUID mid = jdbc.sql("insert into room_messages(room_id, user_id, kind, body) values (?,?,?,?) returning id").param(id).param(u).param(kind).param(body).query(UUID.class).single();
        var out = new LinkedHashMap<String, Object>(); out.put("id", mid); out.put("body", body); if (support != null) out.put("support", support); if (minor) out.put("note", "Email addresses and phone numbers are hidden for safety."); return out;
    }
    @DeleteMapping("/me/rooms/{id}/messages/{mid}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMsg(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @PathVariable UUID mid) {
        UUID u = uid(j); Me me = active(u, id); var m = jdbc.sql("select user_id from room_messages where id = ? and room_id = ?").param(mid).param(id).query().listOfRows(); if (m.isEmpty()) throw nf();
        if (!me.mod() && !u.equals(m.get(0).get("user_id"))) throw forbidden("You can only remove your own messages"); jdbc.sql("update room_messages set deleted = true where id = ?").param(mid).update();
    }
    @GetMapping("/me/rooms/{id}/participation")
    public Map<String, Object> participation(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        UUID u = uid(j); active(u, id); long members = jdbc.sql("select count(*) from room_members where room_id = ? and status = 'active'").param(id).query(Long.class).single();
        long spoke = jdbc.sql("select count(distinct user_id) from room_messages where room_id = ? and kind in ('user','question') and not deleted and user_id is not null").param(id).query(Long.class).single();
        return Map.of("members", members, "not_yet_spoken", Math.max(0, members - spoke), "note", "Only a count is shown. Nobody is named, and quiet is fine: listening counts too.");
    }
    @PostMapping("/me/rooms/{id}/turns")
    public Map<String, Object> turns(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); if (!me.mod()) throw forbidden("Only the owner or a moderator can run turns"); String a = String.valueOf(b.get("action"));
        switch (a) {
            case "start" -> { var ids = new ArrayList<>(jdbc.sql("select user_id from room_members where room_id = ? and status = 'active'").param(id).query(UUID.class).list()); Collections.shuffle(ids, RNG); jdbc.sql("update study_rooms set turns_on = true, turn_index = 0, turn_order = ?::uuid[] where id = ?").param("{" + ids.stream().map(UUID::toString).collect(Collectors.joining(",")) + "}").param(id).update(); }
            case "next" -> jdbc.sql("update study_rooms set turn_index = turn_index + 1 where id = ? and turns_on").param(id).update();
            case "stop" -> jdbc.sql("update study_rooms set turns_on = false, turn_order = null, turn_index = 0 where id = ?").param(id).update();
            default -> throw bad("action must be start, next or stop");
        }
        return detail(u, id);
    }
    @PostMapping("/me/rooms/{id}/timer")
    public Map<String, Object> timer(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); if (!me.mod()) throw forbidden("Only the owner or a moderator can run the timer");
        if (Boolean.TRUE.equals(b.get("stop"))) { jdbc.sql("update study_rooms set timer_started_at = null, timer_minutes = null, timer_kind = null where id = ?").param(id).update(); return detail(u, id); }
        int min; try { min = Integer.parseInt(String.valueOf(b.get("minutes"))); } catch (NumberFormatException e) { throw bad("minutes must be 1 to 180"); } if (min < 1 || min > 180) throw bad("minutes must be 1 to 180");
        String kind = b.get("kind") == null ? "focus" : b.get("kind").toString(); if (!Set.of("focus", "break").contains(kind)) throw bad("kind must be focus or break");
        jdbc.sql("update study_rooms set timer_started_at = now(), timer_minutes = ?, timer_kind = ? where id = ?").param(min).param(kind).param(id).update(); system(id, (kind.equals("focus") ? "Focus time" : "Break") + ": " + min + " minutes."); return detail(u, id);
    }

    // ---------- notes, board, goals, resources ----------
    @GetMapping("/me/rooms/{id}/notes") public Map<String, Object> notes(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { active(uid(j), id); return jdbc.sql("select body, version, updated_at from room_notes where room_id = ?").param(id).query().listOfRows().get(0); }
    @PutMapping("/me/rooms/{id}/notes")
    public org.springframework.http.ResponseEntity<Map<String, Object>> putNotes(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); if (me.status().equals("muted")) throw forbidden("You are muted in this room"); if (me.room().get("status").equals("closed")) throw bad("This room is closed");
        String body = b.get("body") == null ? "" : b.get("body").toString(); if (body.length() > 20000) throw bad("Notes can be up to 20000 characters"); int exp; try { exp = Integer.parseInt(String.valueOf(b.get("expected_version"))); } catch (NumberFormatException e) { throw bad("expected_version is required"); }
        if (isMinor(u)) body = SafetyPolicy.scrub(body);
        int n = jdbc.sql("update room_notes set body = ?, version = version + 1, updated_by = ?, updated_at = now() where room_id = ? and version = ?").param(body).param(u).param(id).param(exp).update();
        var cur = jdbc.sql("select body, version, updated_at from room_notes where room_id = ?").param(id).query().listOfRows().get(0);
        if (n == 0) { var c = new LinkedHashMap<String, Object>(cur); c.put("message", "Someone else changed the notes. Their version is shown; copy your changes in and save again."); return org.springframework.http.ResponseEntity.status(HttpStatus.CONFLICT).body(c); }
        return org.springframework.http.ResponseEntity.ok(cur);
    }
    @GetMapping("/me/rooms/{id}/cards") public List<Map<String, Object>> cards(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { active(uid(j), id); var nm = names(id); return jdbc.sql("select id, user_id, text, color, created_at from room_cards where room_id = ? order by created_at").param(id).query().listOfRows().stream().map(c -> { var m = new LinkedHashMap<>(c); m.put("author", nm.getOrDefault((UUID) c.get("user_id"), "Former member")); return (Map<String, Object>) m; }).toList(); }
    @PostMapping("/me/rooms/{id}/cards") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> addCard(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); if (me.status().equals("muted")) throw forbidden("You are muted in this room"); String t = str(b.get("text"), 280, "text"); if (t == null) throw bad("text is required"); String c = b.get("color") == null ? "yellow" : b.get("color").toString(); if (!COLORS.contains(c)) throw bad("Unknown colour");
        if (jdbc.sql("select count(*) from room_cards where room_id = ?").param(id).query(Long.class).single() >= 100) throw bad("The board is full (100 cards)"); if (isMinor(u)) t = SafetyPolicy.scrub(t);
        return jdbc.sql("insert into room_cards(room_id, user_id, text, color) values (?,?,?,?) returning id, text, color").param(id).param(u).param(t).param(c).query().listOfRows().get(0);
    }
    @DeleteMapping("/me/rooms/{id}/cards/{cid}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delCard(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @PathVariable UUID cid) { UUID u = uid(j); Me me = active(u, id); var r = jdbc.sql("select user_id from room_cards where id = ? and room_id = ?").param(cid).param(id).query().listOfRows(); if (r.isEmpty()) throw nf(); if (!me.mod() && !u.equals(r.get(0).get("user_id"))) throw forbidden("You can only remove your own cards"); jdbc.sql("delete from room_cards where id = ?").param(cid).update(); }
    @GetMapping("/me/rooms/{id}/goals") public List<Map<String, Object>> goals(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { active(uid(j), id); return jdbc.sql("select id, text, done from room_goals where room_id = ? order by created_at").param(id).query().listOfRows(); }
    @PostMapping("/me/rooms/{id}/goals") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> addGoal(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) { active(uid(j), id); String t = str(b.get("text"), 200, "text"); if (t == null) throw bad("text is required"); if (jdbc.sql("select count(*) from room_goals where room_id = ?").param(id).query(Long.class).single() >= 30) throw bad("Up to 30 goals"); return jdbc.sql("insert into room_goals(room_id, text) values (?,?) returning id, text, done").param(id).param(t).query().listOfRows().get(0); }
    @PatchMapping("/me/rooms/{id}/goals/{gid}")
    public Map<String, Object> goal(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @PathVariable UUID gid, @RequestBody Map<String, Object> b) { active(uid(j), id); if (jdbc.sql("update room_goals set done = ? where id = ? and room_id = ?").param(Boolean.TRUE.equals(b.get("done"))).param(gid).param(id).update() == 0) throw nf(); return Map.of("ok", true); }
    @DeleteMapping("/me/rooms/{id}/goals/{gid}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delGoal(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @PathVariable UUID gid) { Me me = active(uid(j), id); if (!me.mod()) throw forbidden("Only the owner or a moderator can remove goals"); jdbc.sql("delete from room_goals where id = ? and room_id = ?").param(gid).param(id).update(); }
    @GetMapping("/me/rooms/{id}/resources") public List<Map<String, Object>> resources(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { active(uid(j), id); return jdbc.sql("select id, title, url from room_resources where room_id = ? order by created_at").param(id).query().listOfRows(); }
    @PostMapping("/me/rooms/{id}/resources") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> addRes(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); active(u, id); String t = str(b.get("title"), 200, "title"), url = str(b.get("url"), 1000, "url"); if (t == null || url == null) throw bad("title and url are required");
        URI p; try { p = URI.create(url); } catch (Exception e) { throw bad("That is not a valid link"); } String s = p.getScheme() == null ? "" : p.getScheme().toLowerCase(); if (!(s.equals("https") || s.equals("http")) || p.getHost() == null || p.getUserInfo() != null) throw bad("Links must start with http:// or https:// and have no password in them");
        if (isMinor(u) && !s.equals("https")) throw bad("Children can share https links only"); if (!app.lifeos.family.Guardian.of(jdbc, u).linksAllowed()) throw app.lifeos.family.Guardian.blocked("link sharing");
        try { return jdbc.sql("insert into room_resources(room_id, user_id, title, url) values (?,?,?,?) returning id, title, url").param(id).param(u).param(t).param(url).query().listOfRows().get(0); } catch (org.springframework.dao.DuplicateKeyException e) { throw new ApiException(HttpStatus.CONFLICT, "Already shared in this room"); }
    }
    @DeleteMapping("/me/rooms/{id}/resources/{rid}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delRes(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @PathVariable UUID rid) { UUID u = uid(j); Me me = active(u, id); var r = jdbc.sql("select user_id from room_resources where id = ? and room_id = ?").param(rid).param(id).query().listOfRows(); if (r.isEmpty()) throw nf(); if (!me.mod() && !u.equals(r.get(0).get("user_id"))) throw forbidden("You can only remove links you shared"); jdbc.sql("delete from room_resources where id = ?").param(rid).update(); }

    // ---------- safety: report and block ----------
    @PostMapping("/me/rooms/{id}/reports") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> report(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); member(u, id); String reason = String.valueOf(b.get("reason")); if (!REASONS.contains(reason)) throw bad("reason must be one of " + new TreeSet<>(REASONS));
        UUID target = b.get("target_user_id") == null ? null : UUID.fromString(b.get("target_user_id").toString()); UUID mid = b.get("message_id") == null ? null : UUID.fromString(b.get("message_id").toString());
        jdbc.sql("insert into room_reports(room_id, reporter_id, target_user_id, message_id, reason, detail) values (?,?,?,?,?,?)").param(id).param(u).param(target).param(mid).param(reason).param(str(b.get("detail"), 500, "detail")).update();
        return Map.of("ok", true, "message", "Thank you. The room owner and moderators can see this report. If someone is in danger, tell a trusted adult or call your local emergency number now.");
    }
    @GetMapping("/me/rooms/{id}/reports")
    public List<Map<String, Object>> reports(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { Me me = active(uid(j), id); if (!me.mod()) throw forbidden("Only the owner or a moderator can see reports"); var nm = names(id); return jdbc.sql("select id, reporter_id, target_user_id, message_id, reason, detail, status, created_at from room_reports where room_id = ? order by created_at desc limit 100").param(id).query().listOfRows().stream().map(r -> { var m = new LinkedHashMap<>(r); m.put("target", r.get("target_user_id") == null ? null : nm.getOrDefault((UUID) r.get("target_user_id"), "Former member")); return (Map<String, Object>) m; }).toList(); }
    @PostMapping("/me/blocks") @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> block(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) {
        UUID u = uid(j), t; try { t = UUID.fromString(String.valueOf(b.get("user_id"))); } catch (Exception e) { throw bad("user_id is required"); } if (t.equals(u)) throw bad("You cannot block yourself");
        if (jdbc.sql("select 1 from users where id = ?").param(t).query().listOfRows().isEmpty()) throw nf();
        jdbc.sql("insert into user_blocks(blocker_id, blocked_id) values (?,?) on conflict do nothing").param(u).param(t).update();
        jdbc.sql("update room_members set status = 'removed' where user_id = ? and status in ('active','muted','pending') and room_id in (select id from study_rooms where owner_id = ?)").param(t).param(u).update();
        return Map.of("ok", true, "message", "Blocked. You will not see their messages and they cannot join your rooms.");
    }
    @DeleteMapping("/me/blocks/{target}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblock(@AuthenticationPrincipal Jwt j, @PathVariable UUID target) { jdbc.sql("delete from user_blocks where blocker_id = ? and blocked_id = ?").param(uid(j)).param(target).update(); }
    @GetMapping("/me/blocks") public List<Map<String, Object>> blocks(@AuthenticationPrincipal Jwt j) { return jdbc.sql("select b.blocked_id as user_id, split_part(u.display_name, ' ', 1) as name from user_blocks b join users u on u.id = b.blocked_id where b.blocker_id = ?").param(uid(j)).query().listOfRows(); }

    // ---------- AI facilitator ----------
    static final Map<String, String> TASKS = Map.ofEntries(
        Map.entry("introduce", "Welcome everyone briefly, introduce the topic in two or three sentences, and say you will help but they lead."),
        Map.entry("objectives", "Suggest 3 clear, small study objectives for this session and ask the group to confirm or change them."),
        Map.entry("discussion_questions", "Write 4 open discussion questions at different levels. Invite, never require, anyone to answer."),
        Map.entry("hint", "Give one hint toward the open question without giving the answer. If several are open, pick the latest."),
        Map.entry("explain", "Explain the hardest idea that came up, in plain words, with one example, then ask the group a check question."),
        Map.entry("exercise", "Write one short group exercise where each person has a distinct part, so everyone can contribute."),
        Map.entry("clarify", "Look at where members seem to disagree and lay out each view fairly, then suggest how they could test which is right."),
        Map.entry("summarise", "Summarise what was discussed and decided, list unresolved questions, and suggest what to revise next. Do not rate or compare people."),
        Map.entry("unresolved", "List the questions that were asked but not answered."),
        Map.entry("followup", "Suggest 5 revision questions or tasks for the whole group to do after this session."));
    private String persona(String kind) { return switch (kind) { case "ai_costudent" -> "You are a friendly fellow student studying alongside the learner. You are not an expert: think aloud, ask questions, and sometimes make an honest mistake the learner can spot only if it is safe. "; case "ai_teacher" -> "You are a patient teacher. Explain step by step and check understanding. "; case "exam" -> "You are an exam coach: concise, exam-focused, calm. "; case "revision" -> "You guide a revision session: recall questions first, explanations after. "; default -> "You are a neutral study facilitator. "; }; }
    private List<Map<String, Object>> recent(UUID room, int n) { var rows = jdbc.sql("select user_id, kind, body, created_at from room_messages where room_id = ? and not deleted and kind <> 'system' order by created_at desc limit " + n).param(room).query().listOfRows(); Collections.reverse(rows); return rows; }
    static String deterministic(String action, String topic, String objective, List<String> questions, List<String> unresolved, int msgs, String notesExcerpt) {
        String t = topic == null || topic.isBlank() ? "today's topic" : topic;
        return switch (action) {
            case "introduce" -> "Welcome. Today's topic is " + t + ". " + (objective != null ? "Your goal: " + objective + " " : "") + "Share what you already know, ask questions any time, and take turns if that helps.";
            case "objectives" -> "Suggested objectives:\n1. Say in your own words what " + t + " is about.\n2. Work one example together.\n3. Write down one question you still have.";
            case "discussion_questions" -> "Questions to discuss (answer any you like):\n1. What is the main idea of " + t + "?\n2. Where would you use it?\n3. What is a common mistake?\n4. How would you explain it to a younger student?";
            case "unresolved" -> unresolved.isEmpty() ? "Every question asked so far has had a reply." : "Questions still without a reply:\n" + unresolved.stream().map(x -> "- " + x).collect(Collectors.joining("\n"));
            case "summarise" -> "Session summary (written without AI): " + msgs + " messages. " + (questions.isEmpty() ? "No questions were asked." : "Questions asked:\n" + questions.stream().map(x -> "- " + x).collect(Collectors.joining("\n"))) + (unresolved.isEmpty() ? "" : "\nStill open:\n" + unresolved.stream().map(x -> "- " + x).collect(Collectors.joining("\n"))) + (notesExcerpt == null || notesExcerpt.isBlank() ? "" : "\nShared notes start: " + (notesExcerpt.length() > 300 ? notesExcerpt.substring(0, 300) + "…" : notesExcerpt));
            default -> null;
        };
    }
    @PostMapping("/me/rooms/{id}/ai")
    public Map<String, Object> ai(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); String action = String.valueOf(b.get("action")); if (!AI_ACTIONS.contains(action)) throw bad("action must be one of " + new TreeSet<>(AI_ACTIONS));
        var room = me.room(); if (room.get("status").equals("closed")) throw bad("This room is closed"); if (!(boolean) room.get("ai_enabled")) throw forbidden("The AI helper is turned off in this room");
        if ((boolean) room.get("silent")) throw forbidden("This is a silent study room. The AI stays quiet unless the owner turns silent mode off."); if (me.status().equals("muted")) throw forbidden("You are muted in this room");
        var msgs = recent(id, 30); boolean anyMinor = names(id).keySet().stream().anyMatch(this::isMinor); var labels = new LinkedHashMap<UUID, String>();
        var lines = new ArrayList<String>(); var questions = new ArrayList<String>(); var unresolved = new ArrayList<String>();
        for (int i = 0; i < msgs.size(); i++) { var m = msgs.get(i); UUID mu = (UUID) m.get("user_id"); String who = m.get("kind").equals("ai") ? "AI" : labels.computeIfAbsent(mu, k -> "Student " + (char) ('A' + labels.size())); String body = m.get("body").toString(); lines.add(who + ": " + body);
            if (m.get("kind").equals("question")) { questions.add(body); boolean answered = false; for (int k = i + 1; k < msgs.size(); k++) { var n = msgs.get(k); if (!n.get("kind").equals("question") && !n.get("kind").equals("system") && !Objects.equals(n.get("user_id"), mu)) { answered = true; break; } } if (!answered) unresolved.add(body); } }
        String topic = (String) room.get("topic"), objective = (String) room.get("objective"); String notes = jdbc.sql("select body from room_notes where room_id = ?").param(id).query(String.class).single();
        var res = new LinkedHashMap<String, Object>(); String text = null; boolean usedAi = false; String det = deterministic(action, topic, objective, questions, unresolved, msgs.size(), notes);
        if (action.equals("unresolved") || (det != null && b.get("workspace_id") == null)) text = det;
        else {
            UUID ws; try { ws = UUID.fromString(String.valueOf(b.get("workspace_id"))); } catch (Exception e) { ws = null; }
            if (ws == null) { if (det == null) throw bad("workspace_id is required for this action"); text = det; }
            else {
                workspaces.requireRole(ws, u, "member");
                String sys = persona(room.get("kind").toString()) + "You are in a study room. Topic: " + (topic == null ? "not set" : topic) + ". Goal: " + (objective == null ? "not set" : objective) + ". You are an AI and must say so if asked. Never identify, rank or compare students, and never call anyone weak or slow. Do not invent facts; if unsure, say so. Invite, never pressure, people to take part. Keep it under 250 words. " + (anyMinor ? "At least one student is a child: use age-appropriate words only. " : "") + TASKS.get(action);
                String um = "Recent chat (students are anonymised):\n" + String.join("\n", lines) + (notes.isBlank() ? "" : "\n\nShared notes:\n" + (notes.length() > 1500 ? notes.substring(0, 1500) : notes)); if (anyMinor) um = SafetyPolicy.scrub(um);
                try { var r = gateway.complete(u, ws, "room", action, List.of(new LlmClient.Msg("system", sys), new LlmClient.Msg("user", um)), 700, 0.5, false); text = r.text(); usedAi = true; res.put("provider", r.provider()); res.put("paid", r.paid()); }
                catch (ApiException e) { if (e.status() != HttpStatus.SERVICE_UNAVAILABLE && e.status() != HttpStatus.CONFLICT) throw e; if (det == null) { res.put("ok", false); res.put("error", e.getMessage()); return res; } text = det; }
            }
        }
        jdbc.sql("insert into room_messages(room_id, user_id, kind, body) values (?, null, 'ai', ?)").param(id).param(text).update();
        res.put("ok", true); res.put("ai", usedAi); res.put("text", text); res.put("note", usedAi ? "Written by an AI from this room's chat and notes. Check it." : "Built-in text, no AI was used."); return res;
    }
    /** Private practice suggestion based only on the caller's own messages. Not posted to the room. */
    @PostMapping("/me/rooms/{id}/ai/private")
    public Map<String, Object> aiPrivate(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); Me me = active(u, id); var mine = jdbc.sql("select body from room_messages where room_id = ? and user_id = ? and not deleted order by created_at desc limit 15").param(id).param(u).query(String.class).list();
        String topic = (String) me.room().get("topic"); String fallback = "Private practice idea" + (topic == null ? "" : " for " + topic) + ": close the chat and write three things you remember, then check them against the notes. " + (mine.isEmpty() ? "You have not posted yet, and that is fine: listening is learning too." : "You posted " + mine.size() + " message" + (mine.size() == 1 ? "" : "s") + ". Pick one idea from the discussion and explain it in your own words.");
        var res = new LinkedHashMap<String, Object>(); res.put("shared_with_room", false);
        try { UUID ws = UUID.fromString(String.valueOf(b.get("workspace_id"))); workspaces.requireRole(ws, u, "member");
            String um = "Topic: " + topic + "\nThe learner's own recent messages:\n" + String.join("\n", mine); if (isMinor(u)) um = SafetyPolicy.scrub(um);
            var r = gateway.complete(u, ws, "room", "private", List.of(new LlmClient.Msg("system", "Give this learner one short, kind, private practice suggestion based only on their messages. Do not judge ability or compare with anyone. Under 120 words."), new LlmClient.Msg("user", um)), 300, 0.4, false); res.put("text", r.text()); res.put("ai", true);
        } catch (ApiException e) { if (e.status() == HttpStatus.NOT_FOUND || e.status() == HttpStatus.FORBIDDEN) throw e; res.put("text", fallback); res.put("ai", false); } catch (Exception e) { res.put("text", fallback); res.put("ai", false); }
        return res;
    }
}
