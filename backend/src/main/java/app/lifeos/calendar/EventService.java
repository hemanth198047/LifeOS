package app.lifeos.calendar;

import app.lifeos.common.ApiException;
import app.lifeos.task.Recurrence;
import java.time.*;
import java.util.*;
import net.fortuna.ical4j.model.Recur;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Native calendar: events (incl. RFC 5545 recurrence expanded in the event's own IANA zone), calendars, conflicts. */
@Service
public class EventService {
    private final JdbcClient jdbc;
    public EventService(JdbcClient jdbc) { this.jdbc = jdbc; }

    // ---- calendars ----
    public List<Map<String, Object>> calendars(UUID ws) {
        return jdbc.sql("select id, name, color, kind, visible from calendars where workspace_id = ? order by created_at").param(ws).query().listOfRows();
    }
    public UUID createCalendar(UUID ws, String name, String color, String kind) {
        return jdbc.sql("insert into calendars(workspace_id, name, color, kind) values (?,?,?,?) returning id")
            .param(ws).param(name.trim()).param(color == null ? "#4F46E5" : color).param(kind == null ? "personal" : kind).query(UUID.class).single();
    }
    public void updateCalendar(UUID ws, UUID id, String name, String color, Boolean visible) {
        if (jdbc.sql("update calendars set name = coalesce(?, name), color = coalesce(?, color), visible = coalesce(?, visible) where id = ? and workspace_id = ?")
            .param(name).param(color).param(visible).param(id).param(ws).update() == 0) throw ApiException.notFound("Calendar");
    }
    public void deleteCalendar(UUID ws, UUID id) {
        if (jdbc.sql("select count(*) from calendars where workspace_id = ?").param(ws).query(Long.class).single() <= 1) throw ApiException.conflict("Keep at least one calendar");
        if (jdbc.sql("delete from calendars where id = ? and workspace_id = ?").param(id).param(ws).update() == 0) throw ApiException.notFound("Calendar");
    }
    public UUID defaultCalendar(UUID ws) {
        return jdbc.sql("select id from calendars where workspace_id = ? order by created_at limit 1").param(ws).query(UUID.class).optional()
            .orElseGet(() -> createCalendar(ws, "Calendar", "#4F46E5", "personal"));
    }

    // ---- events ----
    @Transactional
    public UUID create(UUID ws, UUID userId, EventRequest r) {
        UUID cal = resolveCalendar(ws, r.calendarId());
        validate(r);
        UUID id = jdbc.sql("""
            insert into events(workspace_id, calendar_id, title, description, location, meeting_url, all_day, start_at, end_at, tz, start_date, end_date,
              rrule, busy, locked, travel_minutes, created_by)
            values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) returning id""")
            .param(ws).param(cal).param(r.title().trim()).param(r.description()).param(r.location()).param(r.meetingUrl()).param(r.allDay())
            .param(ts(r.startAt())).param(ts(r.endAt())).param(r.allDay() ? null : r.tz()).param(r.allDay() ? r.startDate() : null).param(r.allDay() ? r.endDate() : null)
            .param(Recurrence.normalize(r.rrule())).param(r.busy() == null || r.busy()).param(r.locked() != null && r.locked()).param(r.travelMinutes() == null ? 0 : r.travelMinutes())
            .param(userId).query(UUID.class).single();
        setReminders(id, r.reminders());
        return id;
    }

    @Transactional
    public void update(UUID ws, UUID id, EventRequest r) {
        validate(r);
        UUID cal = resolveCalendar(ws, r.calendarId());
        int n = jdbc.sql("""
            update events set calendar_id=?, title=?, description=?, location=?, meeting_url=?, all_day=?, start_at=?, end_at=?, tz=?, start_date=?, end_date=?,
              rrule=?, busy=?, locked=?, travel_minutes=?, updated_at=now()
            where id=? and workspace_id=? and deleted_at is null""")
            .param(cal).param(r.title().trim()).param(r.description()).param(r.location()).param(r.meetingUrl()).param(r.allDay())
            .param(ts(r.startAt())).param(ts(r.endAt())).param(r.allDay() ? null : r.tz()).param(r.allDay() ? r.startDate() : null).param(r.allDay() ? r.endDate() : null)
            .param(Recurrence.normalize(r.rrule())).param(r.busy() == null || r.busy()).param(r.locked() != null && r.locked()).param(r.travelMinutes() == null ? 0 : r.travelMinutes())
            .param(id).param(ws).update();
        if (n == 0) throw ApiException.notFound("Event");
        setReminders(id, r.reminders());
    }

    public void delete(UUID ws, UUID id) {
        if (jdbc.sql("update events set deleted_at = now() where id = ? and workspace_id = ? and deleted_at is null").param(id).param(ws).update() == 0) throw ApiException.notFound("Event");
    }

    /** Cancel a single occurrence of a recurring event (local date in the event's zone). */
    public void cancelOccurrence(UUID ws, UUID id, LocalDate date) {
        requireEvent(ws, id);
        jdbc.sql("insert into event_exceptions(event_id, occurrence_date) values (?,?) on conflict do nothing").param(id).param(date).update();
    }

    public Map<String, Object> get(UUID ws, UUID id) {
        var e = jdbc.sql("""
            select id, calendar_id "calendarId", title, description, location, meeting_url "meetingUrl", all_day "allDay", start_at "startAt", end_at "endAt", tz,
                   start_date "startDate", end_date "endDate", rrule, busy, locked, travel_minutes "travelMinutes" from events
            where id = ? and workspace_id = ? and deleted_at is null""").param(id).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Event"));
        var m = new LinkedHashMap<>(e);
        m.put("reminders", jdbc.sql("select offset_minutes from event_reminders where event_id = ? order by 1").param(id).query(Integer.class).list());
        return m;
    }

    /** Occurrences (recurrences expanded) overlapping [from, to). */
    public List<Map<String, Object>> expand(UUID ws, Instant from, Instant to) {
        LocalDate fromD = from.atZone(ZoneOffset.UTC).toLocalDate().minusDays(1), toD = to.atZone(ZoneOffset.UTC).toLocalDate().plusDays(1);
        var rows = jdbc.sql("""
            select e.id, e.calendar_id, c.color, c.name "calendarName", e.title, e.location, e.meeting_url, e.all_day, e.start_at, e.end_at, e.tz,
                   e.start_date, e.end_date, e.rrule, e.busy, e.locked, e.travel_minutes
            from events e join calendars c on c.id = e.calendar_id
            where e.workspace_id = :ws and e.deleted_at is null and c.visible and (
               e.rrule is not null and (e.all_day and e.start_date < :toD or not e.all_day and e.start_at < :to)
               or e.rrule is null and (e.all_day and e.start_date < :toD and e.end_date > :fromD or not e.all_day and e.start_at < :to and e.end_at > :from))""")
            .param("ws", ws).param("from", java.sql.Timestamp.from(from)).param("to", java.sql.Timestamp.from(to)).param("fromD", fromD).param("toD", toD).query().listOfRows();
        Map<UUID, Set<LocalDate>> ex = new HashMap<>();
        if (rows.stream().anyMatch(r -> r.get("rrule") != null)) {
            jdbc.sql("select event_id, occurrence_date from event_exceptions where event_id in (select id from events where workspace_id = ?)").param(ws).query().listOfRows()
                .forEach(r -> ex.computeIfAbsent((UUID) r.get("event_id"), k -> new HashSet<>()).add(((java.sql.Date) r.get("occurrence_date")).toLocalDate()));
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : rows) {
            boolean allDay = (Boolean) r.get("all_day");
            String rrule = (String) r.get("rrule");
            if (allDay) {
                LocalDate s = ((java.sql.Date) r.get("start_date")).toLocalDate(); long days = Math.max(1, java.time.temporal.ChronoUnit.DAYS.between(s, ((java.sql.Date) r.get("end_date")).toLocalDate()));
                if (rrule == null) out.add(occ(r, true, s.toString(), s.plusDays(days).toString(), s));
                else for (LocalDate d : new Recur<LocalDate>(rrule).getDates(s, fromD.minusDays(days), toD)) {
                    if (!ex.getOrDefault(r.get("id"), Set.of()).contains(d)) out.add(occ(r, true, d.toString(), d.plusDays(days).toString(), d));
                }
            } else {
                ZoneId z = ZoneId.of((String) r.get("tz"));
                Instant s = ((java.sql.Timestamp) r.get("start_at")).toInstant(), e = ((java.sql.Timestamp) r.get("end_at")).toInstant();
                Duration dur = Duration.between(s, e);
                if (rrule == null) out.add(occ(r, false, s.toString(), e.toString(), s.atZone(z).toLocalDate()));
                else for (ZonedDateTime d : new Recur<ZonedDateTime>(rrule).getDates(s.atZone(z), from.minus(dur).atZone(z), to.atZone(z))) {
                    LocalDate local = d.toLocalDate();
                    if (!ex.getOrDefault(r.get("id"), Set.of()).contains(local) && d.toInstant().plus(dur).isAfter(from)) out.add(occ(r, false, d.toInstant().toString(), d.toInstant().plus(dur).toString(), local));
                }
            }
        }
        out.sort(Comparator.comparing(m -> (String) m.get("start")));
        return out;
    }

    /** Busy occurrences overlapping the interval (including travel time before start). */
    public List<Map<String, Object>> conflicts(UUID ws, Instant s, Instant e, UUID excludeEventId) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (var o : expand(ws, s.minus(Duration.ofHours(1)), e)) {
            if (!Boolean.TRUE.equals(o.get("busy")) || Boolean.TRUE.equals(o.get("allDay")) || o.get("eventId").equals(excludeEventId)) continue;
            Instant os = Instant.parse((String) o.get("start")).minus(Duration.ofMinutes((Integer) o.get("travelMinutes"))), oe = Instant.parse((String) o.get("end"));
            if (os.isBefore(e) && oe.isAfter(s)) out.add(Map.of("eventId", o.get("eventId"), "title", o.get("title"), "start", o.get("start"), "end", o.get("end")));
        }
        return out;
    }

    private Map<String, Object> occ(Map<String, Object> r, boolean allDay, String start, String end, LocalDate occDate) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("eventId", r.get("id")); m.put("occurrenceDate", occDate.toString()); m.put("title", r.get("title")); m.put("allDay", allDay);
        m.put("start", start); m.put("end", end); m.put("calendarId", r.get("calendar_id")); m.put("color", r.get("color")); m.put("location", r.get("location"));
        m.put("meetingUrl", r.get("meeting_url")); m.put("recurring", r.get("rrule") != null); m.put("busy", r.get("busy")); m.put("locked", r.get("locked")); m.put("travelMinutes", r.get("travel_minutes"));
        m.put("tz", r.get("tz"));
        return m;
    }

    private void validate(EventRequest r) {
        if (r.allDay()) {
            if (r.startDate() == null || r.endDate() == null || !r.endDate().isAfter(r.startDate())) throw new ApiException(HttpStatus.BAD_REQUEST, "All-day events need startDate and a later endDate (end is exclusive)");
        } else {
            if (r.startAt() == null || r.endAt() == null || !r.endAt().isAfter(r.startAt())) throw new ApiException(HttpStatus.BAD_REQUEST, "Event end must be after start");
            if (r.tz() == null) throw new ApiException(HttpStatus.BAD_REQUEST, "tz (IANA zone) is required for timed events");
            try { ZoneId.of(r.tz()); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown time zone"); }
        }
    }
    private UUID resolveCalendar(UUID ws, UUID calendarId) {
        if (calendarId == null) return defaultCalendar(ws);
        if (jdbc.sql("select count(*) from calendars where id = ? and workspace_id = ?").param(calendarId).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Calendar");
        return calendarId;
    }
    private void requireEvent(UUID ws, UUID id) {
        if (jdbc.sql("select count(*) from events where id = ? and workspace_id = ? and deleted_at is null").param(id).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Event");
    }
    private void setReminders(UUID id, List<Integer> reminders) {
        if (reminders == null) return;
        jdbc.sql("delete from event_reminders where event_id = ?").param(id).update();
        for (Integer m : new LinkedHashSet<>(reminders)) jdbc.sql("insert into event_reminders(event_id, offset_minutes) values (?,?) on conflict do nothing").param(id).param(m).update();
    }
    private static java.sql.Timestamp ts(OffsetDateTime t) { return t == null ? null : java.sql.Timestamp.from(t.toInstant()); }
}
