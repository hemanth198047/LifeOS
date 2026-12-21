package app.lifeos.calendar;

import app.lifeos.common.ApiException;
import java.io.StringReader;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.Temporal;
import java.util.*;
import net.fortuna.ical4j.data.CalendarBuilder;
import net.fortuna.ical4j.model.Calendar;
import net.fortuna.ical4j.model.Component;
import net.fortuna.ical4j.model.component.VEvent;
import net.fortuna.ical4j.model.property.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** ICS import (with preview + rollback by batch) and export. Import is idempotent per ICS UID. */
@Service
public class IcsService {
    private static final DateTimeFormatter UTC = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyyMMdd");
    private final JdbcClient jdbc;
    private final EventService events;
    public IcsService(JdbcClient jdbc, EventService events) { this.jdbc = jdbc; this.events = events; }

    record Parsed(String uid, String title, String desc, String location, boolean allDay, Instant start, Instant end, String tz, LocalDate sd, LocalDate ed, String rrule) {}

    List<Parsed> parse(String ics) {
        Calendar cal;
        try { cal = new CalendarBuilder().build(new StringReader(ics)); }
        catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Not a valid .ics file"); }
        List<Parsed> out = new ArrayList<>();
        for (Component c : cal.getComponents(Component.VEVENT)) {
            VEvent v = (VEvent) c;
            Temporal s = v.getDateTimeStart().map(DtStart::getDate).orElse(null);
            if (s == null) continue;
            Temporal e = v.getDateTimeEnd().map(DtEnd::getDate).orElse(null);
            String title = v.getSummary().map(Summary::getValue).orElse("(no title)");
            String uid = v.getUid().map(Uid::getValue).orElse(null);
            String rr = v.getProperty("RRULE").map(p -> ((net.fortuna.ical4j.model.Property) p).getValue()).orElse(null);
            String desc = v.getDescription().map(Description::getValue).orElse(null), loc = v.getLocation().map(Location::getValue).orElse(null);
            if (s instanceof LocalDate sd) {
                LocalDate ed = e instanceof LocalDate d ? d : sd.plusDays(1);
                if (!ed.isAfter(sd)) ed = sd.plusDays(1);
                out.add(new Parsed(uid, title, desc, loc, true, null, null, null, sd, ed, rr));
            } else {
                ZoneId z = s instanceof ZonedDateTime zd ? zd.getZone() : ZoneOffset.UTC;
                Instant si = s instanceof ZonedDateTime zd ? zd.toInstant() : s instanceof OffsetDateTime od ? od.toInstant() : s instanceof Instant i ? i : LocalDateTime.from(s).atZone(z).toInstant();
                Instant ei = e == null ? si.plusSeconds(3600) : e instanceof ZonedDateTime zd ? zd.toInstant() : e instanceof OffsetDateTime od ? od.toInstant() : e instanceof Instant i ? i : LocalDateTime.from(e).atZone(z).toInstant();
                if (!ei.isAfter(si)) ei = si.plusSeconds(3600);
                String tz = z instanceof ZoneOffset ? "UTC" : z.getId();
                out.add(new Parsed(uid, title, desc, loc, false, si, ei, tz, null, null, rr));
            }
        }
        return out;
    }

    public Map<String, Object> preview(UUID ws, String ics) {
        var p = parse(ics);
        long dup = p.stream().filter(x -> x.uid() != null && exists(ws, x.uid())).count();
        return Map.of("total", p.size(), "duplicates", dup, "new", p.size() - dup,
            "sample", p.stream().limit(10).map(x -> Map.of("title", x.title(), "allDay", x.allDay(), "recurring", x.rrule() != null)).toList());
    }

    @Transactional
    public Map<String, Object> importIcs(UUID ws, UUID userId, UUID calendarId, String ics) {
        var p = parse(ics);
        UUID cal = calendarId != null ? calendarId : events.createCalendar(ws, "Imported", "#0EA5E9", "imported");
        UUID batch = UUID.randomUUID();
        int created = 0, skipped = 0;
        for (var x : p) {
            if (x.uid() != null && exists(ws, x.uid())) { skipped++; continue; }
            jdbc.sql("""
                insert into events(workspace_id, calendar_id, title, description, location, all_day, start_at, end_at, tz, start_date, end_date, rrule, ics_uid, import_batch, created_by)
                values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""")
                .param(ws).param(cal).param(x.title()).param(x.desc()).param(x.location()).param(x.allDay())
                .param(x.start() == null ? null : java.sql.Timestamp.from(x.start())).param(x.end() == null ? null : java.sql.Timestamp.from(x.end())).param(x.tz())
                .param(x.sd()).param(x.ed()).param(app.lifeos.task.Recurrence.normalize(x.rrule())).param(x.uid()).param(batch).param(userId).update();
            created++;
        }
        return Map.of("batchId", batch, "created", created, "skippedDuplicates", skipped, "calendarId", cal);
    }

    /** Undo an import: remove everything that batch created. */
    public int rollback(UUID ws, UUID batch) {
        return jdbc.sql("delete from events where workspace_id = ? and import_batch = ?").param(ws).param(batch).update();
    }

    public String export(UUID ws, UUID calendarId) {
        var rows = jdbc.sql("""
            select id, title, description, location, all_day, start_at, end_at, start_date, end_date, rrule, ics_uid from events
            where workspace_id = ? and deleted_at is null and (?::uuid is null or calendar_id = ?) order by created_at""").param(ws).param(calendarId).param(calendarId).query().listOfRows();
        StringBuilder sb = new StringBuilder("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Livoriyo//EN\r\nCALSCALE:GREGORIAN\r\n");
        for (var r : rows) {
            sb.append("BEGIN:VEVENT\r\nUID:").append(r.get("ics_uid") != null ? r.get("ics_uid") : r.get("id") + "@lifeos").append("\r\nDTSTAMP:").append(UTC.format(Instant.now())).append("\r\n");
            if ((Boolean) r.get("all_day")) {
                sb.append("DTSTART;VALUE=DATE:").append(DAY.format(((java.sql.Date) r.get("start_date")).toLocalDate())).append("\r\nDTEND;VALUE=DATE:").append(DAY.format(((java.sql.Date) r.get("end_date")).toLocalDate())).append("\r\n");
            } else {
                sb.append("DTSTART:").append(UTC.format(((java.sql.Timestamp) r.get("start_at")).toInstant())).append("\r\nDTEND:").append(UTC.format(((java.sql.Timestamp) r.get("end_at")).toInstant())).append("\r\n");
            }
            sb.append("SUMMARY:").append(esc((String) r.get("title"))).append("\r\n");
            if (r.get("description") != null) sb.append("DESCRIPTION:").append(esc((String) r.get("description"))).append("\r\n");
            if (r.get("location") != null) sb.append("LOCATION:").append(esc((String) r.get("location"))).append("\r\n");
            if (r.get("rrule") != null) sb.append("RRULE:").append(r.get("rrule")).append("\r\n");
            sb.append("END:VEVENT\r\n");
        }
        return sb.append("END:VCALENDAR\r\n").toString();
    }

    private boolean exists(UUID ws, String uid) {
        return jdbc.sql("select count(*) from events where workspace_id = ? and ics_uid = ? and deleted_at is null").param(ws).param(uid).query(Long.class).single() > 0;
    }
    private static String esc(String s) { return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r", "").replace("\n", "\\n"); }
}
