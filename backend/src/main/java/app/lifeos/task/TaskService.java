package app.lifeos.task;

import app.lifeos.common.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** All queries are scoped by workspace_id; callers must have passed WorkspaceService.requireRole first. */
@Service
public class TaskService {
    static final String COLS = """
        t.id, t.parent_id "parentId", t.life_area_id "lifeAreaId", t.title, t.description, t.status, t.priority,
        t.importance, t.urgency, t.energy, t.difficulty, t.value, t.estimate_minutes "estimateMinutes",
        t.actual_minutes "actualMinutes", t.start_date "startDate", t.due_date "dueDate", t.due_time "dueTime",
        t.due_tz "dueTz", t.deadline, t.recurrence_rrule "recurrenceRrule", t.recurrence_mode "recurrenceMode",
        t.recurrence_until "recurrenceUntil", t.waiting_for "waitingFor", t.delegated_to "delegatedTo",
        t.custom_fields::text "customFields", t.completed_at "completedAt", t.created_at "createdAt",
        t.updated_at "updatedAt", t.version,
        (select count(*) from tasks c where c.parent_id = t.id and c.deleted_at is null) "subtaskCount",
        (select count(*) from tasks c where c.parent_id = t.id and c.deleted_at is null and c.status = 'done') "subtasksDone",
        (select count(*) from checklist_items ci where ci.task_id = t.id) "checklistCount",
        (select count(*) from checklist_items ci where ci.task_id = t.id and ci.done) "checklistDone",
        (select count(*) from task_dependencies d join tasks b on b.id = d.blocked_by_task_id
           where d.task_id = t.id and b.status not in ('done','cancelled') and b.deleted_at is null) "blockedByCount\"""";
    static final String OPEN = "t.status in ('todo','in_progress','waiting')";

    private final JdbcClient jdbc;
    private final ObjectMapper json;
    public TaskService(JdbcClient jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }

    // ---------- queries ----------
    public LocalDate today(UUID userId) {
        String tz = jdbc.sql("select timezone from users where id = ?").param(userId).query(String.class).single();
        return LocalDate.now(ZoneId.of(tz));
    }

    public List<Map<String, Object>> list(UUID ws, UUID userId, String view, UUID areaId, String tag, String q, UUID parentId, boolean topLevel, boolean trash) {
        StringBuilder w = new StringBuilder(" where t.workspace_id = :ws and t.archived_at is null and ")
            .append(trash ? "t.deleted_at is not null" : "t.deleted_at is null");
        Map<String, Object> p = new HashMap<>(); p.put("ws", ws); p.put("today", today(userId));
        switch (view == null ? "open" : view) {
            case "today" -> w.append(" and ").append(OPEN).append(" and t.due_date <= :today");
            case "upcoming" -> w.append(" and ").append(OPEN).append(" and t.due_date > :today");
            case "overdue" -> w.append(" and ").append(OPEN).append(" and t.due_date < :today");
            case "unscheduled" -> w.append(" and ").append(OPEN).append(" and t.due_date is null");
            case "completed" -> w.append(" and t.status = 'done'");
            case "waiting" -> w.append(" and t.status = 'waiting'");
            case "someday" -> w.append(" and t.status = 'someday'");
            case "all" -> { }
            default -> w.append(" and ").append(OPEN);
        }
        if (areaId != null) { w.append(" and t.life_area_id = :area"); p.put("area", areaId); }
        if (parentId != null) { w.append(" and t.parent_id = :parent"); p.put("parent", parentId); }
        else if (topLevel) w.append(" and t.parent_id is null");
        if (tag != null && !tag.isBlank()) {
            w.append(" and exists (select 1 from task_tags tt join tags g on g.id = tt.tag_id where tt.task_id = t.id and lower(g.name) = lower(:tag))");
            p.put("tag", tag);
        }
        if (q != null && !q.isBlank()) { w.append(" and (t.title ilike :q or t.description ilike :q)"); p.put("q", "%" + q.trim() + "%"); }
        String order = " order by (t.due_date is null), t.due_date, t.due_time nulls last, t.priority desc, t.sort_order, t.created_at limit 1000";
        var rows = jdbc.sql("select " + COLS + " from tasks t" + w + order).params(p).query().listOfRows();
        attachTags(ws, rows);
        return rows;
    }

    public Map<String, Object> detail(UUID ws, UUID id) {
        var rows = jdbc.sql("select " + COLS + " from tasks t where t.id = :id and t.workspace_id = :ws").param("id", id).param("ws", ws).query().listOfRows();
        if (rows.isEmpty()) throw ApiException.notFound("Task");
        attachTags(ws, rows);
        var t = new LinkedHashMap<>(rows.get(0));
        t.put("checklist", jdbc.sql("select id, text, done from checklist_items where task_id = ? order by sort_order, text").param(id).query().listOfRows());
        t.put("comments", jdbc.sql("""
            select c.id, c.body, c.created_at "createdAt", u.display_name "author" from task_comments c
            join users u on u.id = c.user_id where c.task_id = ? order by c.created_at""").param(id).query().listOfRows());
        t.put("activity", jdbc.sql("""
            select a.action, a.detail, a.created_at "createdAt" from task_activity a where a.task_id = ? order by a.created_at desc limit 50""").param(id).query().listOfRows());
        t.put("reminders", jdbc.sql("select offset_minutes from task_reminders where task_id = ? order by offset_minutes").param(id).query(Integer.class).list());
        t.put("blockedBy", jdbc.sql("""
            select b.id, b.title, b.status from task_dependencies d join tasks b on b.id = d.blocked_by_task_id
            where d.task_id = ? and b.deleted_at is null""").param(id).query().listOfRows());
        t.put("subtasks", jdbc.sql("select id, title, status from tasks where parent_id = ? and deleted_at is null order by sort_order, created_at").param(id).query().listOfRows());
        return t;
    }

    private void attachTags(UUID ws, List<Map<String, Object>> rows) {
        if (rows.isEmpty()) return;
        var ids = rows.stream().map(r -> (UUID) r.get("id")).toList();
        Map<UUID, List<String>> byTask = new HashMap<>();
        jdbc.sql("select tt.task_id, g.name from task_tags tt join tags g on g.id = tt.tag_id where g.workspace_id = :ws and tt.task_id in (:ids) order by g.name")
            .param("ws", ws).param("ids", ids).query().listOfRows()
            .forEach(r -> byTask.computeIfAbsent((UUID) r.get("task_id"), k -> new ArrayList<>()).add((String) r.get("name")));
        for (int i = 0; i < rows.size(); i++) {
            var m = new LinkedHashMap<>(rows.get(i)); m.put("tags", byTask.getOrDefault(m.get("id"), List.of())); rows.set(i, m);
        }
    }

    public List<Map<String, Object>> possibleDuplicates(UUID ws, String title, UUID excludeId) {
        return jdbc.sql("""
            select id, title, status from tasks where workspace_id = :ws and deleted_at is null and status not in ('done','cancelled')
              and similarity(lower(title), lower(:t)) > 0.7 and (cast(:ex as uuid) is null or id <> cast(:ex as uuid)) limit 5""")
            .param("ws", ws).param("t", title).param("ex", excludeId).query().listOfRows();
    }

    // ---------- mutations ----------
    @Transactional
    public UUID create(UUID ws, UUID userId, TaskRequest r) {
        validateRefs(ws, r, null);
        String rrule = Recurrence.normalize(r.recurrenceRrule());
        LocalDate anchor = rrule == null ? null : (r.dueDate() != null ? r.dueDate() : today(userId));
        UUID id = jdbc.sql("""
            insert into tasks(workspace_id, life_area_id, parent_id, title, description, status, priority, importance, urgency, energy,
              difficulty, value, estimate_minutes, actual_minutes, start_date, due_date, due_time, due_tz, deadline, recurrence_rrule,
              recurrence_mode, recurrence_anchor, recurrence_until, waiting_for, delegated_to, custom_fields, created_by, sort_order)
            values (:ws,:area,:parent,:title,:descr,:status,:prio,:imp,:urg,:energy,:diff,:val,:est,:act,:start,:due,:dtime,:dtz,:deadline,
              :rrule,:rmode,:anchor,:runtil,:wait,:deleg, cast(:custom as jsonb), :user, (select coalesce(max(sort_order),0)+1 from tasks where workspace_id = :ws))
            returning id""")
            .params(bind(ws, r, rrule, anchor)).param("user", userId).query(UUID.class).single();
        applyTagsAndReminders(ws, id, r);
        log(id, userId, "created", r.title());
        return id;
    }

    @Transactional
    public void update(UUID ws, UUID userId, UUID id, TaskRequest r) {
        var cur = load(ws, id);
        validateRefs(ws, r, id);
        String rrule = Recurrence.normalize(r.recurrenceRrule());
        LocalDate anchor = rrule == null ? null : (cur.get("recurrence_anchor") != null && Objects.equals(rrule, cur.get("recurrence_rrule"))
            ? ((java.sql.Date) cur.get("recurrence_anchor")).toLocalDate() : (r.dueDate() != null ? r.dueDate() : today(userId)));
        var p = bind(ws, r, rrule, anchor); p.put("id", id);
        int n = jdbc.sql("""
            update tasks set life_area_id=:area, parent_id=:parent, title=:title, description=:descr, status=:status, priority=:prio,
              importance=:imp, urgency=:urg, energy=:energy, difficulty=:diff, value=:val, estimate_minutes=:est, actual_minutes=:act,
              start_date=:start, due_date=:due, due_time=:dtime, due_tz=:dtz, deadline=:deadline, recurrence_rrule=:rrule,
              recurrence_mode=:rmode, recurrence_anchor=:anchor, recurrence_until=:runtil, waiting_for=:wait, delegated_to=:deleg,
              custom_fields=cast(:custom as jsonb), completed_at = case when :status = 'done' then coalesce(completed_at, now()) else null end,
              updated_at=now(), version=version+1
            where id=:id and workspace_id=:ws and deleted_at is null""").params(p).update();
        if (n == 0) throw ApiException.notFound("Task");
        applyTagsAndReminders(ws, id, r);
        log(id, userId, "updated", null);
    }

    /** Completes the task; recurring tasks advance to their next occurrence and record the completion. */
    @Transactional
    public Map<String, Object> complete(UUID ws, UUID userId, UUID id) {
        var t = load(ws, id);
        long blockers = jdbc.sql("""
            select count(*) from task_dependencies d join tasks b on b.id = d.blocked_by_task_id
            where d.task_id = ? and b.status not in ('done','cancelled') and b.deleted_at is null""").param(id).query(Long.class).single();
        if (blockers > 0) throw ApiException.conflict("Blocked by " + blockers + " unfinished task(s)");
        java.sql.Date due = (java.sql.Date) t.get("due_date");
        jdbc.sql("insert into task_completions(task_id, user_id, due_date) values (?,?,?)").param(id).param(userId).param(due).update();
        String rrule = (String) t.get("recurrence_rrule");
        if (rrule != null) {
            LocalDate today = today(userId);
            boolean byCompletion = "completion".equals(t.get("recurrence_mode"));
            LocalDate anchor = byCompletion ? today : ((java.sql.Date) t.get("recurrence_anchor")).toLocalDate();
            LocalDate after = byCompletion ? today : (due != null ? due.toLocalDate() : today);
            LocalDate until = t.get("recurrence_until") == null ? null : ((java.sql.Date) t.get("recurrence_until")).toLocalDate();
            var next = Recurrence.next(rrule, anchor, after, until);
            if (next.isPresent()) {
                jdbc.sql("update tasks set due_date=?, status='todo', completed_at=null, updated_at=now(), version=version+1 where id=?")
                    .param(next.get()).param(id).update();
                jdbc.sql("update checklist_items set done=false where task_id=?").param(id).update();
                log(id, userId, "completed_recurring", "next " + next.get());
                return Map.of("id", id, "status", "todo", "nextDueDate", next.get().toString());
            }
        }
        jdbc.sql("update tasks set status='done', completed_at=now(), updated_at=now(), version=version+1 where id=?").param(id).update();
        log(id, userId, "completed", null);
        return Map.of("id", id, "status", "done");
    }

    @Transactional
    public void reopen(UUID ws, UUID userId, UUID id) {
        load(ws, id);
        jdbc.sql("update tasks set status='todo', completed_at=null, updated_at=now(), version=version+1 where id=?").param(id).update();
        log(id, userId, "reopened", null);
    }

    /** Skip this occurrence of a recurring task (advances without recording a completion). */
    @Transactional
    public Map<String, Object> skip(UUID ws, UUID userId, UUID id) {
        var t = load(ws, id);
        String rrule = (String) t.get("recurrence_rrule");
        if (rrule == null) throw ApiException.conflict("Task is not recurring");
        java.sql.Date due = (java.sql.Date) t.get("due_date");
        LocalDate anchor = ((java.sql.Date) t.get("recurrence_anchor")).toLocalDate();
        LocalDate until = t.get("recurrence_until") == null ? null : ((java.sql.Date) t.get("recurrence_until")).toLocalDate();
        var next = Recurrence.next(rrule, anchor, due != null ? due.toLocalDate() : today(userId), until);
        if (next.isEmpty()) throw ApiException.conflict("No further occurrences");
        jdbc.sql("update tasks set due_date=?, updated_at=now(), version=version+1 where id=?").param(next.get()).param(id).update();
        log(id, userId, "skipped_occurrence", next.get().toString());
        return Map.of("id", id, "nextDueDate", next.get().toString());
    }

    @Transactional
    public void postpone(UUID ws, UUID userId, UUID id, LocalDate to) {
        load(ws, id);
        jdbc.sql("update tasks set due_date=?, updated_at=now(), version=version+1 where id=?").param(to).param(id).update();
        log(id, userId, "postponed", to.toString());
    }

    @Transactional
    public void trash(UUID ws, UUID userId, UUID id) {
        load(ws, id);
        jdbc.sql("update tasks set deleted_at=now(), updated_at=now(), version=version+1 where id = ? or parent_id = ?").param(id).param(id).update();
        log(id, userId, "trashed", null);
    }

    @Transactional
    public void restore(UUID ws, UUID userId, UUID id) {
        int n = jdbc.sql("update tasks set deleted_at=null, updated_at=now(), version=version+1 where (id = ? or parent_id = ?) and workspace_id = ?")
            .param(id).param(id).param(ws).update();
        if (n == 0) throw ApiException.notFound("Task");
        log(id, userId, "restored", null);
    }

    @Transactional
    public void purge(UUID ws, UUID id) {
        if (jdbc.sql("delete from tasks where id = ? and workspace_id = ? and deleted_at is not null").param(id).param(ws).update() == 0)
            throw ApiException.notFound("Trashed task");
    }

    @Transactional
    public UUID duplicate(UUID ws, UUID userId, UUID id) {
        var d = detail(ws, id);
        UUID copy = jdbc.sql("""
            insert into tasks(workspace_id, life_area_id, parent_id, title, description, status, priority, importance, urgency, energy, difficulty, value,
              estimate_minutes, start_date, due_date, due_time, due_tz, deadline, recurrence_rrule, recurrence_mode, recurrence_anchor, recurrence_until,
              waiting_for, delegated_to, custom_fields, created_by)
            select workspace_id, life_area_id, parent_id, title || ' (copy)', description, case when status in ('done','cancelled') then 'todo' else status end,
              priority, importance, urgency, energy, difficulty, value, estimate_minutes, start_date, due_date, due_time, due_tz, deadline, recurrence_rrule,
              recurrence_mode, recurrence_anchor, recurrence_until, waiting_for, delegated_to, custom_fields, ?
            from tasks where id = ? and workspace_id = ? returning id""").param(userId).param(id).param(ws).query(UUID.class).single();
        jdbc.sql("insert into task_tags select ?, tag_id from task_tags where task_id = ?").param(copy).param(id).update();
        jdbc.sql("insert into checklist_items(task_id, text, sort_order) select ?, text, sort_order from checklist_items where task_id = ?").param(copy).param(id).update();
        jdbc.sql("insert into task_reminders(task_id, offset_minutes) select ?, offset_minutes from task_reminders where task_id = ?").param(copy).param(id).update();
        log(copy, userId, "duplicated", "from " + d.get("id"));
        return copy;
    }

    /** Split a task into subtasks (one per title). */
    @Transactional
    public List<UUID> split(UUID ws, UUID userId, UUID id, List<String> titles) {
        var t = load(ws, id);
        List<UUID> out = new ArrayList<>();
        for (String title : titles) {
            if (title == null || title.isBlank()) continue;
            out.add(jdbc.sql("""
                insert into tasks(workspace_id, life_area_id, parent_id, title, status, created_by, due_date)
                values (?,?,?,?, 'todo', ?, ?) returning id""")
                .param(ws).param(t.get("life_area_id")).param(id).param(title.trim()).param(userId).param(t.get("due_date")).query(UUID.class).single());
        }
        log(id, userId, "split", out.size() + " subtasks");
        return out;
    }

    /** Merge source tasks into the target: moves subtasks, checklist, comments and tags; sources go to trash. */
    @Transactional
    public void merge(UUID ws, UUID userId, UUID target, List<UUID> sources) {
        load(ws, target);
        for (UUID s : sources) {
            if (s.equals(target)) continue;
            var src = load(ws, s);
            jdbc.sql("update tasks set parent_id = ? where parent_id = ? and workspace_id = ?").param(target).param(s).param(ws).update();
            jdbc.sql("update checklist_items set task_id = ? where task_id = ?").param(target).param(s).update();
            jdbc.sql("update task_comments set task_id = ? where task_id = ?").param(target).param(s).update();
            jdbc.sql("insert into task_tags select ?, tag_id from task_tags where task_id = ? on conflict do nothing").param(target).param(s).update();
            jdbc.sql("update tasks set description = concat_ws(E'\\n\\n', description, ?) where id = ?").param("Merged from \"" + src.get("title") + "\": " + (src.get("description") == null ? "" : src.get("description"))).param(target).update();
            jdbc.sql("update tasks set deleted_at = now() where id = ?").param(s).update();
        }
        log(target, userId, "merged", sources.size() + " task(s)");
    }

    @Transactional
    public int bulk(UUID ws, UUID userId, List<UUID> ids, String action, String value) {
        int n = 0;
        for (UUID id : ids) {
            switch (action) {
                case "complete" -> complete(ws, userId, id);
                case "trash" -> trash(ws, userId, id);
                case "restore" -> restore(ws, userId, id);
                case "status" -> { load(ws, id); jdbc.sql("update tasks set status = ?, completed_at = case when ? = 'done' then now() else null end, updated_at=now(), version=version+1 where id = ?").param(value).param(value).param(id).update(); }
                case "priority" -> { load(ws, id); jdbc.sql("update tasks set priority = ?, updated_at=now(), version=version+1 where id = ?").param(Integer.parseInt(value)).param(id).update(); }
                case "lifeArea" -> { load(ws, id); UUID a = value == null || value.isBlank() ? null : UUID.fromString(value); if (a != null) requireArea(ws, a);
                    jdbc.sql("update tasks set life_area_id = ?, updated_at=now(), version=version+1 where id = ?").param(a).param(id).update(); }
                case "postpone" -> postpone(ws, userId, id, LocalDate.parse(value));
                case "addTag" -> { load(ws, id); jdbc.sql("insert into task_tags select ?, ? where not exists (select 1 from task_tags where task_id=? and tag_id=?)").param(id).param(upsertTag(ws, value)).param(id).param(upsertTag(ws, value)).update(); }
                default -> throw new ApiException(HttpStatus.BAD_REQUEST, "Unknown bulk action");
            }
            n++;
        }
        return n;
    }

    // ---------- checklist / comments / dependencies / tags ----------
    public UUID addChecklist(UUID ws, UUID id, String text) {
        load(ws, id);
        return jdbc.sql("insert into checklist_items(task_id, text, sort_order) values (?,?, (select coalesce(max(sort_order),0)+1 from checklist_items where task_id=?)) returning id")
            .param(id).param(text.trim()).param(id).query(UUID.class).single();
    }
    public void updateChecklist(UUID ws, UUID id, UUID itemId, String text, Boolean done) {
        load(ws, id);
        int n = jdbc.sql("update checklist_items set text = coalesce(?, text), done = coalesce(?, done) where id = ? and task_id = ?").param(text).param(done).param(itemId).param(id).update();
        if (n == 0) throw ApiException.notFound("Checklist item");
    }
    public void deleteChecklist(UUID ws, UUID id, UUID itemId) {
        load(ws, id);
        jdbc.sql("delete from checklist_items where id = ? and task_id = ?").param(itemId).param(id).update();
    }
    public UUID addComment(UUID ws, UUID userId, UUID id, String body) {
        load(ws, id);
        return jdbc.sql("insert into task_comments(task_id, user_id, body) values (?,?,?) returning id").param(id).param(userId).param(body.trim()).query(UUID.class).single();
    }

    @Transactional
    public void addDependency(UUID ws, UUID id, UUID blockedBy) {
        load(ws, id); load(ws, blockedBy);
        if (id.equals(blockedBy)) throw ApiException.conflict("A task cannot depend on itself");
        long cycle = jdbc.sql("""
            with recursive up(id) as (select blocked_by_task_id from task_dependencies where task_id = :b
                union select d.blocked_by_task_id from task_dependencies d join up on d.task_id = up.id)
            select count(*) from up where id = :t""").param("b", blockedBy).param("t", id).query(Long.class).single();
        if (cycle > 0) throw ApiException.conflict("That dependency would create a cycle");
        jdbc.sql("insert into task_dependencies(task_id, blocked_by_task_id) values (?,?) on conflict do nothing").param(id).param(blockedBy).update();
    }
    public void removeDependency(UUID ws, UUID id, UUID blockedBy) {
        load(ws, id);
        jdbc.sql("delete from task_dependencies where task_id = ? and blocked_by_task_id = ?").param(id).param(blockedBy).update();
    }

    public List<Map<String, Object>> tags(UUID ws) {
        return jdbc.sql("""
            select g.id, g.name, g.color, (select count(*) from task_tags tt where tt.tag_id = g.id) "taskCount"
            from tags g where g.workspace_id = ? order by lower(g.name)""").param(ws).query().listOfRows();
    }
    public void deleteTag(UUID ws, UUID tagId) { jdbc.sql("delete from tags where id = ? and workspace_id = ?").param(tagId).param(ws).update(); }

    // ---------- templates ----------
    public List<Map<String, Object>> templates(UUID ws) { return jdbc.sql("select id, name from task_templates where workspace_id = ? order by name").param(ws).query().listOfRows(); }
    @Transactional
    public UUID saveTemplate(UUID ws, String name, UUID fromTask) {
        var d = detail(ws, fromTask);
        Map<String, Object> payload = new LinkedHashMap<>();
        for (String k : List.of("title", "description", "priority", "importance", "urgency", "energy", "difficulty", "estimateMinutes", "lifeAreaId", "tags"))
            if (d.get(k) != null) payload.put(k, d.get(k));
        try {
            return jdbc.sql("insert into task_templates(workspace_id, name, payload) values (?,?,?) returning id").param(ws).param(name.trim()).param(json.writeValueAsString(payload)).query(UUID.class).single();
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException(e); }
    }
    @Transactional
    public UUID instantiate(UUID ws, UUID userId, UUID templateId) {
        String payload = jdbc.sql("select payload from task_templates where id = ? and workspace_id = ?").param(templateId).param(ws).query(String.class).optional()
            .orElseThrow(() -> ApiException.notFound("Template"));
        try { return create(ws, userId, json.readValue(payload, TaskRequest.class)); }
        catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Template is invalid"); }
    }

    // ---------- helpers ----------
    Map<String, Object> load(UUID ws, UUID id) {
        return jdbc.sql("select * from tasks where id = ? and workspace_id = ? and deleted_at is null").param(id).param(ws).query().listOfRows().stream().findFirst()
            .orElseThrow(() -> ApiException.notFound("Task"));
    }

    private void validateRefs(UUID ws, TaskRequest r, UUID selfId) {
        if (r.lifeAreaId() != null) requireArea(ws, r.lifeAreaId());
        if (r.parentId() != null) {
            if (r.parentId().equals(selfId)) throw ApiException.conflict("A task cannot be its own parent");
            load(ws, r.parentId());
            if (selfId != null && jdbc.sql("""
                with recursive sub(id) as (select id from tasks where parent_id = :self union select c.id from tasks c join sub on c.parent_id = sub.id)
                select count(*) from sub where id = :p""").param("self", selfId).param("p", r.parentId()).query(Long.class).single() > 0)
                throw ApiException.conflict("A task cannot be moved under its own subtask");
        }
    }

    private void requireArea(UUID ws, UUID areaId) {
        if (jdbc.sql("select count(*) from life_areas where id = ? and workspace_id = ?").param(areaId).param(ws).query(Long.class).single() == 0)
            throw ApiException.notFound("Life area");
    }

    private Map<String, Object> bind(UUID ws, TaskRequest r, String rrule, LocalDate anchor) {
        Map<String, Object> p = new HashMap<>();
        p.put("ws", ws); p.put("area", r.lifeAreaId()); p.put("parent", r.parentId()); p.put("title", r.title().trim()); p.put("descr", r.description());
        p.put("status", r.status() == null ? "todo" : r.status()); p.put("prio", r.priority() == null ? 0 : r.priority());
        p.put("imp", r.importance()); p.put("urg", r.urgency()); p.put("energy", r.energy()); p.put("diff", r.difficulty()); p.put("val", r.value());
        p.put("est", r.estimateMinutes()); p.put("act", r.actualMinutes() == null ? 0 : r.actualMinutes());
        p.put("start", r.startDate()); p.put("due", r.dueDate()); p.put("dtime", r.dueTime()); p.put("dtz", r.dueTz()); p.put("deadline", r.deadline());
        p.put("rrule", rrule); p.put("rmode", r.recurrenceMode() == null ? "calendar" : r.recurrenceMode()); p.put("anchor", anchor); p.put("runtil", r.recurrenceUntil());
        p.put("wait", r.waitingFor()); p.put("deleg", r.delegatedTo());
        try { p.put("custom", json.writeValueAsString(r.customFields() == null ? Map.of() : r.customFields())); }
        catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid custom fields"); }
        return p;
    }

    private void applyTagsAndReminders(UUID ws, UUID id, TaskRequest r) {
        if (r.tags() != null) {
            jdbc.sql("delete from task_tags where task_id = ?").param(id).update();
            for (String name : new LinkedHashSet<>(r.tags()))
                jdbc.sql("insert into task_tags(task_id, tag_id) values (?,?) on conflict do nothing").param(id).param(upsertTag(ws, name)).update();
        }
        if (r.reminders() != null) {
            jdbc.sql("delete from task_reminders where task_id = ?").param(id).update();
            for (Integer m : new LinkedHashSet<>(r.reminders()))
                jdbc.sql("insert into task_reminders(task_id, offset_minutes) values (?,?) on conflict do nothing").param(id).param(m).update();
        }
    }

    UUID upsertTag(UUID ws, String name) {
        String n = name.trim().replaceFirst("^#", "");
        return jdbc.sql("""
            insert into tags(workspace_id, name) values (?, ?)
            on conflict (workspace_id, lower(name)) do update set name = tags.name returning id""").param(ws).param(n).query(UUID.class).single();
    }

    private void log(UUID taskId, UUID userId, String action, String detail) {
        jdbc.sql("insert into task_activity(task_id, user_id, action, detail) values (?,?,?,?)").param(taskId).param(userId).param(action).param(detail).update();
    }
}
