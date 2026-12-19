package app.lifeos.studyplan;

import app.lifeos.common.ApiException;
import app.lifeos.common.UserZone;
import app.lifeos.workspace.WorkspaceService;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** ALIVE A12: study plans and group rooms become real calendar events, and finished study items become real time entries. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}")
public class StudyIntegrationController {
    private final JdbcClient jdbc; private final UserZone zones; private final WorkspaceService workspaces;
    public StudyIntegrationController(JdbcClient jdbc, UserZone zones, WorkspaceService workspaces) { this.jdbc = jdbc; this.zones = zones; this.workspaces = workspaces; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
    private static ApiException nf() { return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }
    private UUID studyCalendar(UUID ws) {
        var r = jdbc.sql("select id from calendars where workspace_id = ? and name = 'Study' limit 1").param(ws).query(UUID.class).optional(); if (r.isPresent()) return r.get();
        return jdbc.sql("insert into calendars(workspace_id, name, color, kind) values (?, 'Study', '#2F9E44', 'personal') returning id").param(ws).query(UUID.class).single();
    }
    private void ownPlan(UUID u, UUID plan) { if (jdbc.sql("select 1 from study_plans where id = ? and user_id = ?").param(plan).param(u).query().listOfRows().isEmpty()) throw nf(); }

    @PostMapping("/study-plans/{plan}/calendar")
    public Map<String, Object> toCalendar(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID plan, @RequestBody(required = false) Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); ownPlan(u, plan); b = b == null ? Map.of() : b;
        LocalTime start; try { start = LocalTime.parse(b.get("start_time") == null ? "17:00" : b.get("start_time").toString()); } catch (Exception e) { throw bad("start_time must look like 17:00"); }
        int days = 14; if (b.get("days") != null) { try { days = Integer.parseInt(b.get("days").toString()); } catch (NumberFormatException e) { throw bad("days must be a number"); } } if (days < 1 || days > 60) throw bad("days must be 1 to 60");
        ZoneId z = zones.of(u); LocalDate today = LocalDate.now(z);
        var items = jdbc.sql("select i.id, i.item_date, i.minutes, i.kind, i.event_id, n.title from study_plan_items i join curriculum_nodes n on n.id = i.node_id where i.plan_id = ? and i.status = 'planned' and i.item_date between ? and ? order by i.item_date, i.created_at, i.id").param(plan).param(Date.valueOf(today)).param(Date.valueOf(today.plusDays(days))).query().listOfRows();
        UUID cal = studyCalendar(ws); int created = 0, skipped = 0; var cursor = new HashMap<LocalDate, LocalTime>();
        for (var it : items) {
            LocalDate d = ((Date) it.get("item_date")).toLocalDate(); LocalTime t = cursor.getOrDefault(d, start); int min = ((Number) it.get("minutes")).intValue();
            LocalDateTime s = LocalDateTime.of(d, t), e = s.plusMinutes(min); if (!e.toLocalDate().equals(d)) { skipped++; continue; }   // would run past midnight
            cursor.put(d, e.toLocalTime().plusMinutes(10));
            if (it.get("event_id") != null) { skipped++; continue; }
            UUID ev = jdbc.sql("insert into events(workspace_id, calendar_id, title, description, all_day, start_at, end_at, tz, created_by, ics_uid) values (?,?,?,?,false,?,?,?,?,?) returning id")
                .param(ws).param(cal).param("Study: " + it.get("title")).param(it.get("kind") + " session, " + min + " minutes. From your study plan.").param(Timestamp.from(s.atZone(z).toInstant())).param(Timestamp.from(e.atZone(z).toInstant())).param(z.getId()).param(u).param("lifeos-study-" + it.get("id")).query(UUID.class).single();
            jdbc.sql("update study_plan_items set event_id = ? where id = ?").param(ev).param(it.get("id")).update(); created++;
        }
        return Map.of("created", created, "skipped", skipped, "calendar", "Study", "note", "Events are placed one after another from " + start + " with 10 minutes between. Move them in the calendar if you like. Re-planning does not move events you already made.");
    }
    @DeleteMapping("/study-plans/{plan}/calendar")
    public Map<String, Object> fromCalendar(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID plan) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); ownPlan(u, plan);
        int n = jdbc.sql("update events set deleted_at = now() where workspace_id = ? and id in (select event_id from study_plan_items where plan_id = ? and event_id is not null)").param(ws).param(plan).update();
        jdbc.sql("update study_plan_items set event_id = null where plan_id = ?").param(plan).update(); return Map.of("removed", n);
    }
    @PostMapping("/study-plans/items/{item}/log-time")
    public Map<String, Object> logTime(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID item) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var r = jdbc.sql("select i.id, i.minutes, i.status, i.time_entry_id, n.title from study_plan_items i join study_plans p on p.id = i.plan_id join curriculum_nodes n on n.id = i.node_id where i.id = ? and p.user_id = ?").param(item).param(u).query().listOfRows(); if (r.isEmpty()) throw nf(); var x = r.get(0);
        if (!"done".equals(x.get("status"))) throw bad("Mark the item done first, then log the time"); if (x.get("time_entry_id") != null) throw new ApiException(HttpStatus.CONFLICT, "Time is already logged for this item");
        int min = ((Number) x.get("minutes")).intValue(); Instant end = Instant.now();
        UUID te = jdbc.sql("insert into time_entries(workspace_id, user_id, note, started_at, ended_at, source) values (?,?,?,?,?, 'manual') returning id").param(ws).param(u).param("Study: " + x.get("title")).param(Timestamp.from(end.minusSeconds(min * 60L))).param(Timestamp.from(end)).query(UUID.class).single();
        jdbc.sql("update study_plan_items set time_entry_id = ? where id = ?").param(te).param(item).update(); return Map.of("ok", true, "minutes", min, "note", "Logged as planned minutes ending now. Edit it in Time if it was different.");
    }
    @PostMapping("/rooms/{room}/calendar")
    public Map<String, Object> roomToCalendar(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID room) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var r = jdbc.sql("select r.name, r.topic, r.starts_at from study_rooms r join room_members m on m.room_id = r.id where r.id = ? and m.user_id = ? and m.status in ('active','muted')").param(room).param(u).query().listOfRows(); if (r.isEmpty()) throw nf();
        Timestamp at = (Timestamp) r.get(0).get("starts_at"); if (at == null) throw bad("This room has no start time. Ask the owner to set one.");
        String uidKey = "lifeos-room-" + room; if (!jdbc.sql("select 1 from events where workspace_id = ? and ics_uid = ? and deleted_at is null").param(ws).param(uidKey).query().listOfRows().isEmpty()) throw new ApiException(HttpStatus.CONFLICT, "Already in your calendar");
        jdbc.sql("insert into events(workspace_id, calendar_id, title, description, all_day, start_at, end_at, tz, created_by, ics_uid) values (?,?,?,?,false,?,?,?,?,?)").param(ws).param(studyCalendar(ws)).param("Study room: " + r.get(0).get("name")).param(r.get(0).get("topic") == null ? "Group study." : "Group study: " + r.get(0).get("topic")).param(at).param(Timestamp.from(at.toInstant().plusSeconds(3600))).param(zones.of(u).getId()).param(u).param(uidKey).update();
        return Map.of("ok", true, "note", "Added as a 1 hour event. It does not update if the room time changes.");
    }
}
