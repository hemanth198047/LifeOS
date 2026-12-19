package app.lifeos.planner;

import app.lifeos.calendar.EventService;
import app.lifeos.common.ApiException;
import app.lifeos.planner.Scheduler.*;
import java.sql.Time;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PlannerService {
    private final JdbcClient jdbc;
    private final EventService events;
    public PlannerService(JdbcClient jdbc, EventService events) { this.jdbc = jdbc; this.events = events; }

    public Map<String, Object> prefs(UUID user) {
        jdbc.sql("insert into planning_prefs(user_id, timezone) select id, coalesce(timezone, 'UTC') from users where id = ? on conflict do nothing").param(user).update();
        return jdbc.sql("""
            select working_days "workingDays", work_start::text "workStart", work_end::text "workEnd", lunch_start::text "lunchStart", lunch_minutes "lunchMinutes",
                   buffer_minutes "bufferMinutes", max_focus_block_minutes "maxFocusBlockMinutes", max_consecutive_meetings "maxConsecutiveMeetings",
                   no_meetings_after::text "noMeetingsAfter", evening_start::text "eveningStart", hard_tasks_morning "hardTasksMorning",
                   quiet_start::text "quietStart", quiet_end::text "quietEnd", timezone, country, default_estimate_minutes "defaultEstimateMinutes"
            from planning_prefs where user_id = ?""").param(user).query().listOfRows().get(0);
    }

    public void savePrefs(UUID user, Map<String, Object> b) {
        prefs(user);
        try { if (b.get("timezone") != null) ZoneId.of((String) b.get("timezone")); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown time zone"); }
        jdbc.sql("""
            update planning_prefs set working_days = coalesce(?, working_days), work_start = coalesce(?::time, work_start), work_end = coalesce(?::time, work_end),
              lunch_start = coalesce(?::time, lunch_start), lunch_minutes = coalesce(?, lunch_minutes), buffer_minutes = coalesce(?, buffer_minutes),
              max_focus_block_minutes = coalesce(?, max_focus_block_minutes), max_consecutive_meetings = coalesce(?, max_consecutive_meetings),
              hard_tasks_morning = coalesce(?, hard_tasks_morning), timezone = coalesce(?, timezone), country = coalesce(?, country),
              default_estimate_minutes = coalesce(?, default_estimate_minutes),
              evening_start = case when ? then ?::time else evening_start end, quiet_start = case when ? then ?::time else quiet_start end,
              quiet_end = case when ? then ?::time else quiet_end end, no_meetings_after = case when ? then ?::time else no_meetings_after end
            where user_id = ?""")
            .param(s(b, "workingDays")).param(s(b, "workStart")).param(s(b, "workEnd")).param(s(b, "lunchStart")).param(i(b, "lunchMinutes")).param(i(b, "bufferMinutes"))
            .param(i(b, "maxFocusBlockMinutes")).param(i(b, "maxConsecutiveMeetings")).param((Boolean) b.get("hardTasksMorning")).param(s(b, "timezone")).param(s(b, "country"))
            .param(i(b, "defaultEstimateMinutes"))
            .param(b.containsKey("eveningStart")).param(s(b, "eveningStart")).param(b.containsKey("quietStart")).param(s(b, "quietStart"))
            .param(b.containsKey("quietEnd")).param(s(b, "quietEnd")).param(b.containsKey("noMeetingsAfter")).param(s(b, "noMeetingsAfter")).param(user).update();
    }

    /** The day view: occurrences, blocks, tasks due, conflicts between blocks/events. */
    public Map<String, Object> day(UUID ws, UUID user, LocalDate date, ZoneId zone) {
        Instant from = date.atStartOfDay(zone).toInstant(), to = date.plusDays(1).atStartOfDay(zone).toInstant();
        var occ = events.expand(ws, from, to);
        var blocks = blocks(ws, user, from, to);
        var due = jdbc.sql("""
            select id, title, status, priority, due_time::text "dueTime", estimate_minutes "estimateMinutes" from tasks
            where workspace_id = ? and deleted_at is null and status not in ('done','cancelled') and due_date = ? order by due_time nulls last, priority desc""").param(ws).param(date).query().listOfRows();
        List<Map<String, Object>> conflicts = new ArrayList<>();
        for (var b : blocks) {
            Instant bs = ((java.sql.Timestamp) b.get("startAt")).toInstant(), be = ((java.sql.Timestamp) b.get("endAt")).toInstant();
            for (var o : occ) {
                if (!Boolean.TRUE.equals(o.get("busy")) || Boolean.TRUE.equals(o.get("allDay"))) continue;
                Instant os = Instant.parse((String) o.get("start")), oe = Instant.parse((String) o.get("end"));
                if (os.isBefore(be) && oe.isAfter(bs)) conflicts.add(Map.of("blockId", b.get("id"), "eventId", o.get("eventId"), "eventTitle", o.get("title")));
            }
        }
        var note = jdbc.sql("select intention, gratitude, accomplishments, reflection, shutdown_at \"shutdownAt\" from daily_notes where user_id = ? and workspace_id = ? and plan_date = ?")
            .param(user).param(ws).param(date).query().listOfRows().stream().findFirst().orElse(null);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("date", date.toString()); m.put("occurrences", occ); m.put("blocks", blocks); m.put("dueTasks", due); m.put("conflicts", conflicts); m.put("note", note);
        return m;
    }

    public List<Map<String, Object>> blocks(UUID ws, UUID user, Instant from, Instant to) {
        return jdbc.sql("""
            select id, task_id "taskId", title, start_at "startAt", end_at "endAt", locked, source, reason from time_blocks
            where workspace_id = ? and user_id = ? and start_at < ? and end_at > ? order by start_at""")
            .param(ws).param(user).param(java.sql.Timestamp.from(to)).param(java.sql.Timestamp.from(from)).query().listOfRows();
    }

    /** Preview (apply=false) or apply a plan for the date. Replaces earlier unlocked auto blocks for that day. */
    @Transactional
    public Map<String, Object> autoPlan(UUID ws, UUID user, LocalDate date, ZoneId zone, boolean apply, Instant now) {
        var pm = prefs(user);
        LocalTime lunchStart = LocalTime.parse(clock((String) pm.get("lunchStart")));
        Prefs p = new Prefs(LocalTime.parse(clock((String) pm.get("workStart"))), LocalTime.parse(clock((String) pm.get("workEnd"))), (Integer) pm.get("bufferMinutes"),
            (Integer) pm.get("maxFocusBlockMinutes"), (Boolean) pm.get("hardTasksMorning"), pm.get("eveningStart") == null ? null : LocalTime.parse(clock((String) pm.get("eveningStart"))),
            (Integer) pm.get("defaultEstimateMinutes"));
        String days = (String) pm.get("workingDays");
        String dow = date.getDayOfWeek().name().substring(0, 2);
        boolean workDay = Arrays.asList(days.split(",")).contains(dow);
        Instant dayStart = date.atStartOfDay(zone).toInstant(), dayEnd = date.plusDays(1).atStartOfDay(zone).toInstant();

        List<Interval> busy = new ArrayList<>();
        for (var o : events.expand(ws, dayStart, dayEnd)) {
            if (!Boolean.TRUE.equals(o.get("busy")) || Boolean.TRUE.equals(o.get("allDay"))) continue;
            busy.add(new Interval(Instant.parse((String) o.get("start")).minus(Duration.ofMinutes((Integer) o.get("travelMinutes"))), Instant.parse((String) o.get("end"))));
        }
        busy.add(new Interval(date.atTime(lunchStart).atZone(zone).toInstant(), date.atTime(lunchStart).plusMinutes((Integer) pm.get("lunchMinutes")).atZone(zone).toInstant()));
        UUID batch = UUID.randomUUID();
        if (apply) jdbc.sql("delete from time_blocks where workspace_id = ? and user_id = ? and source = 'auto' and not locked and start_at >= ? and start_at < ?")
            .param(ws).param(user).param(java.sql.Timestamp.from(dayStart)).param(java.sql.Timestamp.from(dayEnd)).update();
        List<UUID> alreadyBlocked = new ArrayList<>();
        for (var b : blocks(ws, user, dayStart, dayEnd)) {
            busy.add(new Interval(((java.sql.Timestamp) b.get("startAt")).toInstant(), ((java.sql.Timestamp) b.get("endAt")).toInstant()));
            if (b.get("taskId") != null) alreadyBlocked.add((UUID) b.get("taskId"));
        }
        if (!workDay) return result(date, batch, new Scheduler.Plan(List.of(), List.of(), List.of()), apply, "Not a working day per your planning preferences");

        var rows = jdbc.sql("""
            select t.id, t.title, t.priority, t.importance, t.urgency, t.due_date, t.deadline, t.due_time, t.due_tz, t.estimate_minutes, t.energy, t.difficulty
            from tasks t where t.workspace_id = ? and t.deleted_at is null and t.status in ('todo','in_progress')
              and (t.due_date <= ? or t.deadline <= ? or t.priority >= 3)
              and not exists (select 1 from task_dependencies d join tasks b on b.id = d.blocked_by_task_id where d.task_id = t.id and b.status not in ('done','cancelled') and b.deleted_at is null)
            order by t.id""").param(ws).param(date).param(date.plusDays(2)).query().listOfRows();
        List<Candidate> cands = new ArrayList<>();
        for (var r : rows) {
            UUID id = (UUID) r.get("id");
            if (alreadyBlocked.contains(id)) continue;
            LocalDate dd = r.get("due_date") == null ? null : ((java.sql.Date) r.get("due_date")).toLocalDate();
            Instant dueAt = null;
            if (dd != null && r.get("due_time") != null) {
                String tz = (String) r.get("due_tz");
                dueAt = dd.atTime(((Time) r.get("due_time")).toLocalTime()).atZone(tz == null ? zone : ZoneId.of(tz)).toInstant();
                if (!dd.equals(date)) dueAt = null;
            }
            cands.add(new Candidate(id, (String) r.get("title"), ((Number) r.get("priority")).intValue(), num(r.get("importance")), num(r.get("urgency")), dd,
                r.get("deadline") == null ? null : ((java.sql.Date) r.get("deadline")).toLocalDate(), dueAt, num(r.get("estimate_minutes")), (String) r.get("energy"), num(r.get("difficulty"))));
        }
        var plan = Scheduler.plan(date, zone, p, busy, cands, now);
        if (apply) for (var pl : plan.placed()) {
            jdbc.sql("insert into time_blocks(workspace_id, user_id, task_id, title, start_at, end_at, source, plan_batch, reason) values (?,?,?,?,?,?,'auto',?,?)")
                .param(ws).param(user).param(pl.taskId()).param(pl.title()).param(java.sql.Timestamp.from(pl.start())).param(java.sql.Timestamp.from(pl.end())).param(batch).param(pl.reason()).update();
        }
        return result(date, batch, plan, apply, null);
    }

    @Transactional
    public int undoPlan(UUID ws, UUID user, UUID batch) {
        return jdbc.sql("delete from time_blocks where workspace_id = ? and user_id = ? and plan_batch = ?").param(ws).param(user).param(batch).update();
    }

    public UUID addBlock(UUID ws, UUID user, UUID taskId, String title, Instant s, Instant e, boolean locked) {
        if (!e.isAfter(s)) throw new ApiException(HttpStatus.BAD_REQUEST, "Block end must be after start");
        if (taskId != null && jdbc.sql("select count(*) from tasks where id = ? and workspace_id = ?").param(taskId).param(ws).query(Long.class).single() == 0) throw ApiException.notFound("Task");
        String t = title;
        if ((t == null || t.isBlank()) && taskId != null) t = jdbc.sql("select title from tasks where id = ?").param(taskId).query(String.class).single();
        if (t == null || t.isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "Block needs a title or a task");
        return jdbc.sql("insert into time_blocks(workspace_id, user_id, task_id, title, start_at, end_at, locked) values (?,?,?,?,?,?,?) returning id")
            .param(ws).param(user).param(taskId).param(t).param(java.sql.Timestamp.from(s)).param(java.sql.Timestamp.from(e)).param(locked).query(UUID.class).single();
    }
    public void updateBlock(UUID ws, UUID user, UUID id, Instant s, Instant e, Boolean locked) {
        if (s != null && e != null && !e.isAfter(s)) throw new ApiException(HttpStatus.BAD_REQUEST, "Block end must be after start");
        if (jdbc.sql("update time_blocks set start_at = coalesce(?, start_at), end_at = coalesce(?, end_at), locked = coalesce(?, locked), source = case when ?::timestamptz is not null then 'manual' else source end where id = ? and workspace_id = ? and user_id = ?")
            .param(s == null ? null : java.sql.Timestamp.from(s)).param(e == null ? null : java.sql.Timestamp.from(e)).param(locked).param(s == null ? null : java.sql.Timestamp.from(s)).param(id).param(ws).param(user).update() == 0) throw ApiException.notFound("Block");
    }
    public void deleteBlock(UUID ws, UUID user, UUID id) {
        if (jdbc.sql("delete from time_blocks where id = ? and workspace_id = ? and user_id = ?").param(id).param(ws).param(user).update() == 0) throw ApiException.notFound("Block");
    }

    /** Move unfinished tasks due on a past day to another day (the "rollover" step of the evening ritual). */
    public int rollover(UUID ws, LocalDate from, LocalDate to) {
        return jdbc.sql("update tasks set due_date = ?, updated_at = now(), version = version + 1 where workspace_id = ? and deleted_at is null and status in ('todo','in_progress') and due_date = ?")
            .param(to).param(ws).param(from).update();
    }

    public void saveNote(UUID ws, UUID user, LocalDate date, Map<String, Object> b) {
        jdbc.sql("""
            insert into daily_notes(user_id, workspace_id, plan_date, intention, gratitude, accomplishments, reflection) values (?,?,?,?,?,?,?)
            on conflict (user_id, workspace_id, plan_date) do update set intention = coalesce(excluded.intention, daily_notes.intention), gratitude = coalesce(excluded.gratitude, daily_notes.gratitude),
              accomplishments = coalesce(excluded.accomplishments, daily_notes.accomplishments), reflection = coalesce(excluded.reflection, daily_notes.reflection)""")
            .param(user).param(ws).param(date).param(s(b, "intention")).param(s(b, "gratitude")).param(s(b, "accomplishments")).param(s(b, "reflection")).update();
    }

    /** Shutdown ritual: record completion and summarise what is done vs still open for that day. */
    public Map<String, Object> shutdown(UUID ws, UUID user, LocalDate date, ZoneId zone) {
        saveNote(ws, user, date, Map.of());
        jdbc.sql("update daily_notes set shutdown_at = now() where user_id = ? and workspace_id = ? and plan_date = ?").param(user).param(ws).param(date).update();
        Instant from = date.atStartOfDay(zone).toInstant(), to = date.plusDays(1).atStartOfDay(zone).toInstant();
        var done = jdbc.sql("select id, title from tasks where workspace_id = ? and completed_at >= ? and completed_at < ? order by completed_at").param(ws).param(java.sql.Timestamp.from(from)).param(java.sql.Timestamp.from(to)).query().listOfRows();
        var open = jdbc.sql("select id, title from tasks where workspace_id = ? and deleted_at is null and status in ('todo','in_progress') and due_date <= ? order by priority desc").param(ws).param(date).query().listOfRows();
        return Map.of("completed", done, "stillOpen", open);
    }

    private Map<String, Object> result(LocalDate date, UUID batch, Scheduler.Plan plan, boolean applied, String message) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("date", date.toString()); m.put("applied", applied); m.put("batchId", applied ? batch : null); m.put("message", message);
        m.put("placed", plan.placed().stream().map(x -> Map.of("taskId", x.taskId(), "title", x.title(), "start", x.start().toString(), "end", x.end().toString(), "reason", x.reason())).toList());
        m.put("unplaced", plan.unplaced().stream().map(x -> Map.of("taskId", x.taskId(), "title", x.title(), "reason", x.reason())).toList());
        return m;
    }
    private static String clock(String t) { return t.length() > 5 ? t.substring(0, 5) : t; }
    private static String s(Map<String, Object> b, String k) { Object v = b.get(k); return v == null || v.toString().isBlank() ? null : v.toString(); }
    private static Integer i(Map<String, Object> b, String k) { Object v = b.get(k); return v instanceof Number n ? n.intValue() : null; }
    private static Integer num(Object o) { return o == null ? null : ((Number) o).intValue(); }
}
