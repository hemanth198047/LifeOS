package app.lifeos.notify;

import app.lifeos.calendar.EventService;
import java.sql.Time;
import java.time.*;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Reminder engine. A periodic job turns task/event reminder offsets into notification rows.
 * Idempotent: (user_id, dedupe_key) is unique, so overlapping runs or several app instances never produce duplicates.
 * Quiet hours defer delivery (snoozed_until = end of quiet window) instead of dropping the reminder.
 */
@Service
public class NotificationService {
    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private static final Duration CATCH_UP = Duration.ofHours(24);
    private final JdbcClient jdbc;
    private final EventService events;
    public NotificationService(JdbcClient jdbc, EventService events) { this.jdbc = jdbc; this.events = events; }

    @Scheduled(fixedDelayString = "${lifeos.notifications.poll-ms:30000}", initialDelay = 15000)
    public void tick() {
        try { generate(Instant.now()); } catch (Exception e) { log.warn("Reminder generation failed: {}", e.toString()); }
    }

    public int generate(Instant now) {
        int created = 0;
        var tasks = jdbc.sql("""
            select t.id, t.title, t.workspace_id, t.created_by, t.due_date, t.due_time, t.due_tz, r.offset_minutes
            from tasks t join task_reminders r on r.task_id = t.id
            where t.deleted_at is null and t.status not in ('done','cancelled') and t.created_by is not null and t.due_date is not null
              and t.due_date between current_date - 3 and current_date + 10""").query().listOfRows();
        for (var r : tasks) {
            UUID user = (UUID) r.get("created_by");
            var prefs = prefsFor(user);
            ZoneId z = zone((String) r.get("due_tz"), prefs.zone);
            LocalDate d = ((java.sql.Date) r.get("due_date")).toLocalDate();
            LocalTime tm = r.get("due_time") == null ? LocalTime.of(9, 0) : ((Time) r.get("due_time")).toLocalTime();
            Instant due = d.atTime(tm).atZone(z).toInstant();
            Instant fire = due.minus(Duration.ofMinutes(((Number) r.get("offset_minutes")).longValue()));
            created += emit(now, fire, prefs, user, (UUID) r.get("workspace_id"), "task_reminder", (String) r.get("title"),
                r.get("due_time") == null ? "Due " + d : "Due " + d + " " + tm, "task", (UUID) r.get("id"), "task:" + r.get("id") + ":" + r.get("offset_minutes") + ":" + due);
        }
        // Events: expand each workspace's reminder-bearing events in a window around now.
        var evs = jdbc.sql("select distinct e.workspace_id, e.created_by from events e join event_reminders er on er.event_id = e.id where e.deleted_at is null and e.created_by is not null").query().listOfRows();
        for (var w : evs) {
            UUID ws = (UUID) w.get("workspace_id"), user = (UUID) w.get("created_by");
            var prefs = prefsFor(user);
            var rem = jdbc.sql("select event_id, offset_minutes from event_reminders where event_id in (select id from events where workspace_id = ? and created_by = ?)").param(ws).param(user).query().listOfRows();
            Map<UUID, List<Integer>> byEvent = new HashMap<>();
            for (var r : rem) byEvent.computeIfAbsent((UUID) r.get("event_id"), k -> new ArrayList<>()).add(((Number) r.get("offset_minutes")).intValue());
            for (var o : events.expand(ws, now.minus(CATCH_UP), now.plus(Duration.ofDays(2)))) {
                if (Boolean.TRUE.equals(o.get("allDay")) || !byEvent.containsKey(o.get("eventId")) || !byEvent.get(o.get("eventId")).stream().findAny().isPresent()) continue;
                Instant start = Instant.parse((String) o.get("start"));
                for (int off : byEvent.get(o.get("eventId"))) {
                    created += emit(now, start.minus(Duration.ofMinutes(off)), prefs, user, ws, "event_reminder", (String) o.get("title"),
                        "Starts " + start.atZone(zone(null, prefs.zone)).toLocalTime().withSecond(0).withNano(0), "event", (UUID) o.get("eventId"), "event:" + o.get("eventId") + ":" + off + ":" + start);
                }
            }
        }
        created += habitAndRoutineReminders(now);
        created += lifeAdminReminders(now);
        return created;
    }

    /** Habits/routines with a reminder_time: fire at that local time on scheduled days unless already done today. One per (item, local date). */
    private int habitAndRoutineReminders(Instant now) {
        int created = 0;
        var habits = jdbc.sql("select id, workspace_id, user_id, name, reminder_time, schedule_days, period from habits where archived_at is null and reminder_time is not null").query().listOfRows();
        for (var h : habits) {
            UUID user = (UUID) h.get("user_id"); var prefs = prefsFor(user); ZoneId z = zone(null, prefs.zone); LocalDate today = now.atZone(z).toLocalDate();
            if (!"day".equals(h.get("period")) || !onDay((String) h.get("schedule_days"), today)) continue;
            if (jdbc.sql("select count(*) from habit_logs where habit_id = ? and log_date = ?").param(h.get("id")).param(today).query(Long.class).single() > 0) continue;
            if (jdbc.sql("select count(*) from habit_pauses where user_id = ? and (habit_id is null or habit_id = ?) and ? between from_date and to_date").param(user).param(h.get("id")).param(today).query(Long.class).single() > 0) continue;
            Instant fire = today.atTime(((Time) h.get("reminder_time")).toLocalTime()).atZone(z).toInstant();
            created += emit(now, fire, prefs, user, (UUID) h.get("workspace_id"), "habit_reminder", (String) h.get("name"), "Habit check-in", "habit", (UUID) h.get("id"), "habit:" + h.get("id") + ":" + today);
        }
        var routines = jdbc.sql("select id, workspace_id, user_id, name, reminder_time, days from routines where archived_at is null and reminder_time is not null").query().listOfRows();
        for (var r : routines) {
            UUID user = (UUID) r.get("user_id"); var prefs = prefsFor(user); ZoneId z = zone(null, prefs.zone); LocalDate today = now.atZone(z).toLocalDate();
            if (!onDay((String) r.get("days"), today)) continue;
            Instant fire = today.atTime(((Time) r.get("reminder_time")).toLocalTime()).atZone(z).toInstant();
            created += emit(now, fire, prefs, user, (UUID) r.get("workspace_id"), "routine_reminder", (String) r.get("name"), "Time for your routine", "routine", (UUID) r.get("id"), "routine:" + r.get("id") + ":" + today);
        }
        return created;
    }

    /**
     * Date-driven reminders for life administration. Fires at 09:00 in the owner's zone, N days before the date. Titles are what the user typed; never amounts, document numbers or file content.
     * Personal records notify their owner; shared household/trip records notify every member of the workspace.
     */
    private int lifeAdminReminders(Instant now) {
        int created = 0;
        record Src(String kind, String sql, String body, String refType, int fixedDays) {}
        List<Src> personal = List.of(
            new Src("bill_reminder", "select r.id, r.workspace_id, r.user_id uid, r.name title, r.next_due due, r.remind_days_before days from fin_recurring r where r.active and r.next_due is not null and r.next_due between current_date - 2 and current_date + 62", "Payment due", "finance", -1),
            new Src("document_expiry", "select d.id, d.workspace_id, d.user_id uid, d.title, d.expires_on due, d.remind_days_before days from documents d where d.archived_at is null and d.expires_on is not null and d.expires_on between current_date - 2 and current_date + 372", "Document expires", "document", -1),
            new Src("certification_expiry", "select c.id, c.workspace_id, c.user_id uid, c.title, c.expires_on due, 30 days from career_records c where c.kind = 'certification' and c.expires_on between current_date - 2 and current_date + 32", "Certification expires", "career", -1),
            new Src("followup_reminder", "select i.id, i.workspace_id, i.user_id uid, i.follow_up title, i.follow_up_due due, 0 days from interactions i where i.follow_up is not null and not i.follow_up_done and i.follow_up_due between current_date - 2 and current_date + 2", "Follow-up due", "contact", -1));
        for (Src s : personal) for (var r : jdbc.sql(s.sql()).query().listOfRows()) {
            UUID user = (UUID) r.get("uid"); var prefs = prefsFor(user); LocalDate due = ((java.sql.Date) r.get("due")).toLocalDate();
            Instant fire = due.minusDays(((Number) r.get("days")).longValue()).atTime(9, 0).atZone(zone(null, prefs.zone)).toInstant();
            created += emit(now, fire, prefs, user, (UUID) r.get("workspace_id"), s.kind(), (String) r.get("title"), s.body() + " " + due, s.refType(), (UUID) r.get("id"), s.kind() + ":" + r.get("id") + ":" + due);
        }
        // Birthdays and anniversaries of your contacts: the day before, 09:00.
        for (var r : jdbc.sql("select c.id, c.workspace_id, c.user_id, c.name, x.label, x.d from contacts c cross join lateral (values ('Birthday', c.birthday), ('Anniversary', c.anniversary)) x(label, d) where c.archived_at is null and x.d is not null").query().listOfRows()) {
            UUID user = (UUID) r.get("user_id"); var prefs = prefsFor(user); ZoneId z = zone(null, prefs.zone); LocalDate d = ((java.sql.Date) r.get("d")).toLocalDate(), today = now.atZone(z).toLocalDate();
            LocalDate next = safe(d, today.getYear()); if (next.isBefore(today.minusDays(1))) next = safe(d, today.getYear() + 1);
            created += emit(now, next.minusDays(1).atTime(9, 0).atZone(z).toInstant(), prefs, user, (UUID) r.get("workspace_id"), "date_reminder", r.get("name") + ": " + r.get("label").toString().toLowerCase(), "Tomorrow, " + next, "contact", (UUID) r.get("id"), "date:" + r.get("id") + ":" + r.get("label") + ":" + next);
        }
        // Cards due for revision: one nudge per day when at least one card is due.
        for (var r : jdbc.sql("select user_id, workspace_id, count(*) n from cards where due_on <= current_date + 1 group by 1,2").query().listOfRows()) {
            UUID user = (UUID) r.get("user_id"); var prefs = prefsFor(user); ZoneId z = zone(null, prefs.zone); LocalDate today = now.atZone(z).toLocalDate();
            long n = jdbc.sql("select count(*) from cards where user_id = ? and workspace_id = ? and due_on <= ?").param(user).param(r.get("workspace_id")).param(today).query(Long.class).single();
            if (n > 0) created += emit(now, today.atTime(9, 0).atZone(z).toInstant(), prefs, user, (UUID) r.get("workspace_id"), "revision_reminder", n + " flashcards ready to review", "Keep your streak going", "learning", null, "cards:" + user + ":" + r.get("workspace_id") + ":" + today);
        }
        // Shared items: notify every workspace member.
        record Shared(String kind, String sql, String body, String refType, int days) {}
        List<Shared> shared = List.of(
            new Shared("chore_reminder", "select id, workspace_id, title, next_due due from chores where archived_at is null and next_due between current_date - 2 and current_date + 2", "Chore due", "chore", 0),
            new Shared("maintenance_reminder", "select id, workspace_id, name title, next_due due from maintenance_items where archived_at is null and next_due between current_date - 2 and current_date + 5", "Service due", "maintenance", 3),
            new Shared("warranty_reminder", "select id, workspace_id, name title, warranty_until due from maintenance_items where archived_at is null and warranty_until between current_date - 2 and current_date + 32", "Warranty ends", "maintenance", 30));
        for (Shared s : shared) for (var r : jdbc.sql(s.sql()).query().listOfRows()) {
            LocalDate due = ((java.sql.Date) r.get("due")).toLocalDate();
            for (UUID user : jdbc.sql("select user_id from workspace_members where workspace_id = ?").param(r.get("workspace_id")).query(UUID.class).list()) {
                var prefs = prefsFor(user); Instant fire = due.minusDays(s.days()).atTime(9, 0).atZone(zone(null, prefs.zone)).toInstant();
                created += emit(now, fire, prefs, user, (UUID) r.get("workspace_id"), s.kind(), (String) r.get("title"), s.body() + " " + due, s.refType(), (UUID) r.get("id"), s.kind() + ":" + r.get("id") + ":" + due);
            }
        }
        // Trip items with a reminder offset fire in absolute time (the stored instant), so time zones are handled by the instant itself.
        for (var r : jdbc.sql("select i.id, i.workspace_id, i.title, i.starts_at, i.remind_minutes, t.created_by from trip_items i join trips t on t.id = i.trip_id where i.remind_minutes is not null and i.starts_at between now() - interval '1 day' and now() + interval '15 days'").query().listOfRows()) {
            Instant start = ((java.sql.Timestamp) r.get("starts_at")).toInstant(); UUID user = (UUID) r.get("created_by"); if (user == null) continue; var prefs = prefsFor(user);
            created += emit(now, start.minus(Duration.ofMinutes(((Number) r.get("remind_minutes")).longValue())), prefs, user, (UUID) r.get("workspace_id"), "trip_reminder", (String) r.get("title"), "Starts " + start, "trip", (UUID) r.get("id"), "trip:" + r.get("id") + ":" + start);
        }
        return created;
    }
    private static LocalDate safe(LocalDate d, int year) { return d.getMonthValue() == 2 && d.getDayOfMonth() == 29 && !java.time.Year.isLeap(year) ? LocalDate.of(year, 2, 28) : LocalDate.of(year, d.getMonthValue(), d.getDayOfMonth()); }

    private static boolean onDay(String days, LocalDate d) {
        if (days == null || days.isBlank()) return true;
        String code = d.getDayOfWeek().name().substring(0, 2);
        return java.util.Arrays.asList(days.toUpperCase().split("\\s*,\\s*")).contains(code);
    }

    private int emit(Instant now, Instant fire, Prefs prefs, UUID user, UUID ws, String kind, String title, String body, String refType, UUID refId, String key) {
        if (fire.isAfter(now) || fire.isBefore(now.minus(CATCH_UP))) return 0;
        Instant snooze = quietUntil(fire, prefs);
        return jdbc.sql("""
            insert into notifications(user_id, workspace_id, kind, title, body, ref_type, ref_id, fire_at, dedupe_key, snoozed_until) values (?,?,?,?,?,?,?,?,?,?)
            on conflict (user_id, dedupe_key) do nothing""")
            .param(user).param(ws).param(kind).param(title).param(body).param(refType).param(refId).param(java.sql.Timestamp.from(fire)).param(key)
            .param(snooze == null ? null : java.sql.Timestamp.from(snooze)).update();
    }

    /** If fire time is inside the user's quiet window, the instant the window ends; otherwise null. */
    static Instant quietUntil(Instant fire, Prefs p) {
        if (p.quietStart == null || p.quietEnd == null) return null;
        ZonedDateTime l = fire.atZone(ZoneId.of(p.zone));
        LocalTime t = l.toLocalTime(), s = p.quietStart, e = p.quietEnd;
        boolean wraps = s.isAfter(e), inside = wraps ? (!t.isBefore(s) || t.isBefore(e)) : (!t.isBefore(s) && t.isBefore(e));
        if (!inside) return null;
        LocalDate endDay = wraps && !t.isBefore(s) ? l.toLocalDate().plusDays(1) : l.toLocalDate();
        return endDay.atTime(e).atZone(l.getZone()).toInstant();
    }

    record Prefs(String zone, LocalTime quietStart, LocalTime quietEnd) {}
    private Prefs prefsFor(UUID user) {
        return jdbc.sql("select coalesce(p.timezone, u.timezone) timezone, p.quiet_start, p.quiet_end from users u left join planning_prefs p on p.user_id = u.id where u.id = ?").param(user).query().listOfRows().stream().findFirst()
            .map(r -> new Prefs((String) r.get("timezone"), r.get("quiet_start") == null ? null : ((Time) r.get("quiet_start")).toLocalTime(), r.get("quiet_end") == null ? null : ((Time) r.get("quiet_end")).toLocalTime()))
            .orElse(new Prefs("UTC", null, null));
    }
    private static ZoneId zone(String preferred, String fallback) {
        try { return ZoneId.of(preferred != null ? preferred : fallback); } catch (Exception e) { return ZoneOffset.UTC; }
    }

    // ---- API ----
    public List<Map<String, Object>> due(UUID user, boolean unreadOnly) {
        return jdbc.sql("""
            select id, kind, title, body, ref_type "refType", ref_id "refId", fire_at "fireAt", read_at "readAt" from notifications
            where user_id = ? and fire_at <= now() and (snoozed_until is null or snoozed_until <= now()) and (not ? or read_at is null)
            order by fire_at desc limit 100""").param(user).param(unreadOnly).query().listOfRows();
    }
    public void markRead(UUID user, UUID id) { jdbc.sql("update notifications set read_at = now() where id = ? and user_id = ?").param(id).param(user).update(); }
    public void markAllRead(UUID user) { jdbc.sql("update notifications set read_at = now() where user_id = ? and read_at is null").param(user).update(); }
    public void snooze(UUID user, UUID id, int minutes) {
        jdbc.sql("update notifications set snoozed_until = now() + make_interval(mins => ?), read_at = null where id = ? and user_id = ?").param(minutes).param(id).param(user).update();
    }
}
