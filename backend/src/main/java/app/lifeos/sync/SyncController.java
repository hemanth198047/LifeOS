package app.lifeos.sync;

import app.lifeos.common.ApiException;
import app.lifeos.story.StoryController;
import app.lifeos.workspace.WorkspaceService;
import java.time.*;
import java.util.*;
import org.jsoup.Jsoup;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * Sync for the mobile app (and any other offline client). Pull = changes since a per-table cursor; push = a batch of client edits.
 * The server clock decides order: every row has a server-set updated_at. A client edit is applied only if the row has not changed on the server since
 * the version the client last saw (baseUpdatedAt); otherwise the server row is returned (server wins) and the client adopts it. Deletes are tombstones.
 * Wire format is snake_case; updated_at values are opaque strings that must be echoed back unchanged.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/sync")
public class SyncController {
    /** table, writable columns as "name:sqltype", extra read-only columns sent to clients, personal (user_id), soft-delete column (null = hard delete). */
    record Tbl(String name, List<String> cols, List<String> readOnly, boolean personal, String soft, String ownerCol) {}
    static final Map<String, Tbl> TABLES = new LinkedHashMap<>();
    static {
        TABLES.put("tasks", new Tbl("tasks", List.of("life_area_id:uuid", "parent_id:uuid", "title:text", "description:text", "status:text", "priority:smallint", "energy:text", "estimate_minutes:int", "start_date:date", "due_date:date", "due_time:time", "waiting_for:text", "sort_order:bigint", "completed_at:timestamptz"), List.of("recurrence_rrule", "created_at"), false, "deleted_at", "created_by"));
        TABLES.put("notes", new Tbl("notes", List.of("title:text", "format:text", "body:text", "body_text:text", "pinned:boolean", "note_date:date"), List.of("kind", "locked", "created_at"), false, "archived_at", "created_by"));
        TABLES.put("goals", new Tbl("goals", List.of("title:text", "purpose:text", "horizon:text", "status:text", "target_date:date", "start_value:numeric", "target_value:numeric", "current_value:numeric", "unit:text", "completed_at:timestamptz"), List.of("created_at"), false, null, null));
        TABLES.put("habits", new Tbl("habits", List.of("name:text", "description:text", "direction:text", "measure:text", "unit:text", "target:numeric", "period:text", "times_per_period:int", "schedule_days:text", "reminder_time:time"), List.of("created_at"), true, "archived_at", null));
        TABLES.put("inbox_items", new Tbl("inbox_items", List.of("kind:text", "raw_text:text", "status:text", "source:text", "processed_at:timestamptz"), List.of("created_at"), false, null, "created_by"));
        TABLES.put("places", new Tbl("places", List.of("name:text", "kind:text", "address:text", "notes:text"), List.of("created_at"), false, null, null));
        TABLES.put("contacts", new Tbl("contacts", List.of("name:text", "category:text", "organization:text", "email:text", "phone:text", "birthday:date", "notes:text"), List.of("created_at"), true, "archived_at", null));
        TABLES.put("entity_links", new Tbl("entity_links", List.of("from_type:text", "from_id:uuid", "to_type:text", "to_id:uuid", "role:text", "note:text"), List.of("private", "created_at", "created_by"), false, null, "created_by"));
        TABLES.put("habit_logs", new Tbl("habit_logs", List.of("value:numeric", "note:text"), List.of(), true, null, null));
    }
    private static final Map<String, String> REFS = Map.of("tasks.parent_id", "tasks", "tasks.life_area_id", "life_areas");
    private static final int PAGE = 300, MAX_PUSH = 100;

    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final StoryController story;
    public SyncController(JdbcClient jdbc, WorkspaceService workspaces, StoryController story) { this.jdbc = jdbc; this.workspaces = workspaces; this.story = story; }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }

    @GetMapping("/info")
    Map<String, Object> info(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        workspaces.requireRole(ws, uid(j), "viewer");
        return Map.of("protocol", 1, "tables", TABLES.keySet(), "serverTime", jdbc.sql("select clock_timestamp()::text").query(String.class).single(), "maxPush", MAX_PUSH);
    }

    /**
     * Changes since the per-table cursors. First page of a sync run passes overlap=true so rows committed slightly out of order are not missed
     * (applying a change twice is harmless). Continue with the returned cursors and overlap=false while hasMore is true.
     */
    @PostMapping("/pull")
    Map<String, Object> pull(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody(required = false) Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); b = b == null ? Map.of() : b;
        Map<?, ?> in = b.get("cursors") instanceof Map<?, ?> m ? m : Map.of(); boolean overlap = Boolean.TRUE.equals(b.get("overlap"));
        List<Map<String, Object>> changes = new ArrayList<>(); Map<String, Object> cursors = new LinkedHashMap<>(); boolean more = false;
        for (Tbl t : TABLES.values()) {
            String since = in.get(t.name()) == null ? "1970-01-01T00:00:00+00" : in.get(t.name()).toString(); ts(since);
            String sel = t.name().equals("habit_logs") ? "select (l.habit_id::text || '|' || l.log_date::text) as rid, l.updated_at::text as upd, false as del, to_jsonb(l) - 'updated_at' as data from habit_logs l join habits h on h.id = l.habit_id where h.workspace_id = ? and h.user_id = ? and l.updated_at > cast(? as timestamptz) - cast(? as interval) order by l.updated_at, l.habit_id, l.log_date limit " + (PAGE + 1)
                : "select t.id::text as rid, t.updated_at::text as upd, " + (t.soft() == null ? "false" : "t." + t.soft() + " is not null") + " as del, jsonb_strip_nulls(to_jsonb(t)) - 'search' - 'body_text' - 'updated_at' - 'workspace_id'" + (t.personal() ? " - 'user_id'" : "") + " as data from " + t.name() + " t where t.workspace_id = ? "
                  + (t.personal() ? "and t.user_id = ? " : t.name().equals("entity_links") ? "and (not t.private or t.created_by = ?) " : "and cast(? as uuid) is not null ") + "and t.updated_at > cast(? as timestamptz) - cast(? as interval) order by t.updated_at, t.id limit " + (PAGE + 1);
            var rows = jdbc.sql(sel).param(ws).param(u).param(since).param(overlap ? "5 seconds" : "0 seconds").query().listOfRows(); boolean cut = rows.size() > PAGE; if (cut) { rows = rows.subList(0, PAGE); more = true; }
            for (var r : rows) { Map<String, Object> c = new LinkedHashMap<>(); c.put("table", t.name()); c.put("id", r.get("rid")); c.put("updated_at", r.get("upd")); c.put("deleted", r.get("del")); c.put("data", parseJson(r.get("data"))); changes.add(c); }
            cursors.put(t.name(), rows.isEmpty() ? since : maxTs(since, rows.get(rows.size() - 1).get("upd").toString()));
        }
        String tc = in.get("_tombstones") == null ? "1970-01-01T00:00:00+00" : in.get("_tombstones").toString(); ts(tc);
        var tombs = jdbc.sql("select id, tbl, record_id, deleted_at::text as at from sync_tombstones where workspace_id = ? and id > ? order by id limit " + (PAGE + 1)).param(ws).param(in.get("_tombstoneId") == null ? 0L : Long.parseLong(in.get("_tombstoneId").toString())).query().listOfRows();
        boolean tcut = tombs.size() > PAGE; if (tcut) { tombs = tombs.subList(0, PAGE); more = true; } long lastTomb = in.get("_tombstoneId") == null ? 0L : Long.parseLong(in.get("_tombstoneId").toString());
        for (var r : tombs) { Map<String, Object> c = new LinkedHashMap<>(); c.put("table", r.get("tbl")); c.put("id", r.get("record_id")); c.put("updated_at", r.get("at")); c.put("deleted", true); c.put("data", Map.of()); changes.add(c); lastTomb = ((Number) r.get("id")).longValue(); }
        cursors.put("_tombstoneId", lastTomb);
        return Map.of("changes", changes, "cursors", cursors, "hasMore", more, "serverTime", jdbc.sql("select clock_timestamp()::text").query(String.class).single());
    }

    @PostMapping("/push")
    Map<String, Object> push(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        if (!(b.get("changes") instanceof List<?> list)) throw new ApiException(HttpStatus.BAD_REQUEST, "changes must be a list");
        if (list.size() > MAX_PUSH) throw new ApiException(HttpStatus.BAD_REQUEST, "At most " + MAX_PUSH + " changes per request");
        List<Map<String, Object>> results = new ArrayList<>();
        for (Object o : list) {
            Map<String, Object> res = new LinkedHashMap<>(); results.add(res);
            if (!(o instanceof Map<?, ?> c)) { res.put("status", "rejected"); res.put("error", "Invalid change"); continue; }
            String table = String.valueOf(c.get("table")), id = String.valueOf(c.get("id")), op = String.valueOf(c.get("op")); res.put("table", table); res.put("id", id);
            try {
                Tbl t = TABLES.get(table); if (t == null) throw new Reject("Unknown table"); String base = c.get("base_updated_at") == null ? null : c.get("base_updated_at").toString(); if (base != null) ts(base);
                Map<String, Object> data = c.get("data") instanceof Map<?, ?> m ? castMap(m) : Map.of();
                if (table.equals("habit_logs")) log(ws, u, id, op, base, data, res); else if ("delete".equals(op)) delete(t, ws, u, id, res); else if ("upsert".equals(op)) upsert(t, ws, u, id, base, data, res); else throw new Reject("Unknown op");
            } catch (Reject e) { res.clear(); res.put("table", table); res.put("id", id); res.put("status", "rejected"); res.put("error", e.getMessage()); }
            catch (DataAccessException e) { res.clear(); res.put("table", table); res.put("id", id); res.put("status", "rejected"); res.put("error", "Invalid or missing field"); }
        }
        return Map.of("results", results);
    }

    static class Reject extends RuntimeException { Reject(String m) { super(m); } }

    private void upsert(Tbl t, UUID ws, UUID u, String idStr, String base, Map<String, Object> data, Map<String, Object> res) {
        UUID id = uuid(idStr); String where = "t.id = ?";
        var cur = jdbc.sql("select t.workspace_id, " + (t.personal() ? "t.user_id" : "null::uuid") + " as uid, (cast(? as timestamptz) is null or t.updated_at > cast(? as timestamptz)) as newer from " + t.name() + " t where " + where).param(base).param(base).param(id).query().listOfRows();
        if (!cur.isEmpty()) {
            var r = cur.get(0); if (!ws.equals(r.get("workspace_id")) || (t.personal() && !u.equals(r.get("uid")))) throw new Reject("Id already in use");
            if (Boolean.TRUE.equals(r.get("newer"))) { conflict(t, ws, u, id, res); return; }
        }
        if (cur.isEmpty() && base != null) { res.put("status", "conflict"); res.put("deleted", true); return; }   // deleted on the server since the client last saw it
        Map<String, Object> vals = new LinkedHashMap<>(); for (String spec : t.cols()) { String[] p = spec.split(":"); if (data.containsKey(p[0]) || (cur.isEmpty() && data.containsKey(p[0]))) vals.put(p[0], coerce(t, p[0], p[1], data.get(p[0]))); }
        if (t.name().equals("entity_links")) { linkChecks(ws, u, vals, cur.isEmpty()); }
        if (t.name().equals("notes")) noteBody(ws, id, vals, cur.isEmpty());
        if (t.name().equals("tasks") && vals.containsKey("status")) { boolean done = "done".equals(vals.get("status")); if (!vals.containsKey("completed_at")) vals.put("completed_at", done ? Instant.now().toString() : null); }
        for (String col : vals.keySet()) { String ref = REFS.get(t.name() + "." + col); if (ref != null && vals.get(col) != null && jdbc.sql("select count(*) from " + ref + " where id = ? and workspace_id = ?").param(uuid(vals.get(col).toString())).param(ws).query(Long.class).single() == 0) throw new Reject("Referenced record not found"); }
        Map<String, String> types = new HashMap<>(); for (String s : t.cols()) types.put(s.split(":")[0], s.split(":")[1]);
        String upd;
        if (cur.isEmpty()) {
            List<String> names = new ArrayList<>(List.of("id", "workspace_id")); List<String> ph = new ArrayList<>(List.of("?", "?")); List<Object> ps = new ArrayList<>(List.of(id, ws));
            if (t.personal()) { names.add("user_id"); ph.add("?"); ps.add(u); } else if (t.ownerCol() != null) { names.add(t.ownerCol()); ph.add("?"); ps.add(u); }
            if (t.name().equals("entity_links")) { names.add("private"); ph.add("?"); ps.add(StoryController.personal(String.valueOf(vals.get("from_type"))) || StoryController.personal(String.valueOf(vals.get("to_type")))); }
            for (var e : vals.entrySet()) { names.add(e.getKey()); ph.add("cast(? as " + types.get(e.getKey()) + ")"); ps.add(e.getValue()); }
            try { var st = jdbc.sql("insert into " + t.name() + "(" + String.join(",", names) + ") values (" + String.join(",", ph) + ") returning updated_at::text").params(ps); upd = st.query(String.class).single(); }
            catch (org.springframework.dao.DuplicateKeyException e) { if (t.name().equals("entity_links")) { res.put("status", "duplicate"); return; } throw e; }
        } else {
            if (vals.isEmpty()) { upd = jdbc.sql("select updated_at::text from " + t.name() + " where id = ?").param(id).query(String.class).single(); }
            else { List<String> sets = new ArrayList<>(); List<Object> ps = new ArrayList<>(); for (var e : vals.entrySet()) { sets.add(e.getKey() + " = cast(? as " + types.get(e.getKey()) + ")"); ps.add(e.getValue()); } if (t.soft() != null && t.name().equals("tasks") == false) { /* un-archive on edit is not implied */ }
                ps.add(id); ps.add(ws); upd = jdbc.sql("update " + t.name() + " set " + String.join(", ", sets) + " where id = ? and workspace_id = ? returning updated_at::text").params(ps).query(String.class).single(); }
        }
        res.put("status", "applied"); res.put("updated_at", upd);
    }

    private void delete(Tbl t, UUID ws, UUID u, String idStr, Map<String, Object> res) {
        UUID id = uuid(idStr); String own = t.personal() ? " and user_id = ?" : t.name().equals("entity_links") ? " and created_by = ?" : "";
        var st = jdbc.sql(t.soft() != null ? "update " + t.name() + " set " + t.soft() + " = coalesce(" + t.soft() + ", now()) where id = ? and workspace_id = ?" + own + " returning updated_at::text" : "delete from " + t.name() + " where id = ? and workspace_id = ?" + own + " returning updated_at::text").param(id).param(ws);
        if (!own.isEmpty()) st = st.param(u);
        var r = st.query(String.class).list(); res.put("status", "applied"); if (!r.isEmpty()) res.put("updated_at", r.get(0));
    }

    private void log(UUID ws, UUID u, String id, String op, String base, Map<String, Object> data, Map<String, Object> res) {
        String[] p = id.split("\\|"); if (p.length != 2) throw new Reject("Bad habit log id"); UUID hid = uuid(p[0]); LocalDate day; try { day = LocalDate.parse(p[1]); } catch (Exception e) { throw new Reject("Bad date"); }
        if (jdbc.sql("select count(*) from habits where id = ? and workspace_id = ? and user_id = ?").param(hid).param(ws).param(u).query(Long.class).single() == 0) throw new Reject("Habit not found");
        if ("delete".equals(op)) { jdbc.sql("delete from habit_logs where habit_id = ? and log_date = ?").param(hid).param(day).update(); res.put("status", "applied"); return; }
        if (!"upsert".equals(op)) throw new Reject("Unknown op");
        var cur = jdbc.sql("select updated_at::text as upd, (cast(? as timestamptz) is null or updated_at > cast(? as timestamptz)) as newer from habit_logs where habit_id = ? and log_date = ?").param(base).param(base).param(hid).param(day).query().listOfRows();
        if (!cur.isEmpty() && Boolean.TRUE.equals(cur.get(0).get("newer"))) { res.put("status", "conflict"); res.put("server", jdbc.sql("select to_jsonb(l) - 'updated_at' from habit_logs l where habit_id = ? and log_date = ?").param(hid).param(day).query(String.class).single()); res.put("updated_at", cur.get(0).get("upd")); res.put("server", parseJson(res.get("server"))); return; }
        String val = coerce(Tbl_LOG, "value", "numeric", data.getOrDefault("value", 1)) == null ? "1" : coerce(Tbl_LOG, "value", "numeric", data.getOrDefault("value", 1)).toString(); String note = data.get("note") == null ? null : clip(data.get("note").toString(), 1000);
        res.put("updated_at", jdbc.sql("insert into habit_logs(habit_id, log_date, value, note) values (?,?,cast(? as numeric),?) on conflict (habit_id, log_date) do update set value = excluded.value, note = excluded.note returning updated_at::text").param(hid).param(day).param(val).param(note).query(String.class).single()); res.put("status", "applied");
    }
    private static final Tbl Tbl_LOG = TABLES.get("habit_logs");

    private void conflict(Tbl t, UUID ws, UUID u, UUID id, Map<String, Object> res) {
        var r = jdbc.sql("select t.updated_at::text as upd, " + (t.soft() == null ? "false" : "t." + t.soft() + " is not null") + " as del, jsonb_strip_nulls(to_jsonb(t)) - 'search' - 'body_text' - 'updated_at' - 'workspace_id'" + (t.personal() ? " - 'user_id'" : "") + " as data from " + t.name() + " t where t.id = ? and t.workspace_id = ?").param(id).param(ws).query().listOfRows();
        res.put("status", "conflict"); if (!r.isEmpty()) { res.put("updated_at", r.get(0).get("upd")); res.put("deleted", r.get(0).get("del")); res.put("server", parseJson(r.get(0).get("data"))); }
    }

    private void linkChecks(UUID ws, UUID u, Map<String, Object> v, boolean isNew) {
        if (!isNew) { v.keySet().retainAll(List.of("role", "note")); }
        else { for (String k : List.of("from_type", "from_id", "to_type", "to_id")) if (v.get(k) == null) throw new Reject("Missing " + k);
            String ft = v.get("from_type").toString(), tt = v.get("to_type").toString(); if (!StoryController.known(ft) || !StoryController.known(tt)) throw new Reject("Unknown record type");
            if (v.get("from_id").equals(v.get("to_id")) && ft.equals(tt)) throw new Reject("A record cannot link to itself");
            if (story.describe(ws, u, ft, uuid(v.get("from_id").toString())).isEmpty() || story.describe(ws, u, tt, uuid(v.get("to_id").toString())).isEmpty()) throw new Reject("Linked record not found"); }
        if (v.get("role") != null && !List.of("who", "what", "when", "where", "why", "how", "related").contains(v.get("role").toString())) throw new Reject("Unknown role");
    }
    private void noteBody(UUID ws, UUID id, Map<String, Object> v, boolean isNew) {
        var cur = isNew ? List.<Map<String, Object>>of() : jdbc.sql("select format, locked from notes where id = ?").param(id).query().listOfRows();
        if (!cur.isEmpty() && Boolean.TRUE.equals(cur.get(0).get("locked"))) throw new Reject("This note is locked");
        String fmt = v.get("format") != null ? v.get("format").toString() : cur.isEmpty() ? "text" : cur.get(0).get("format").toString(); if (!List.of("html", "markdown", "text").contains(fmt)) throw new Reject("Unknown format");
        if (isNew && !v.containsKey("format")) v.put("format", fmt);
        if (v.get("body") != null) { String body = v.get("body").toString(); if (body.length() > 200_000) throw new Reject("Note too long"); if (fmt.equals("html")) { body = app.lifeos.note.NoteHtml.clean(body); v.put("body", body); }
            v.put("body_text", fmt.equals("html") ? Jsoup.parse(body).text() : body); } else v.remove("body_text");
        if (v.containsKey("title") && (v.get("title") == null || v.get("title").toString().isBlank())) throw new Reject("Title is required");
    }

    private Object coerce(Tbl t, String col, String type, Object v) {
        if (v == null) return null; String s = v.toString();
        try { return switch (type) {
            case "text" -> { if (s.length() > (col.equals("body") ? 200_000 : 20_000)) throw new Reject(col + " too long"); yield s; }
            case "uuid" -> uuid(s).toString();
            case "date" -> s.isEmpty() ? null : LocalDate.parse(s.length() > 10 ? s.substring(0, 10) : s).toString();
            case "time" -> s.isEmpty() ? null : LocalTime.parse(s).toString();
            case "timestamptz" -> s.isEmpty() ? null : OffsetDateTime.parse(s).toString();
            case "boolean" -> String.valueOf(v instanceof Boolean ? v : Boolean.parseBoolean(s));
            case "int", "smallint", "bigint" -> String.valueOf(new java.math.BigDecimal(s).longValueExact());
            case "numeric" -> new java.math.BigDecimal(s).toPlainString();
            default -> throw new Reject("Unsupported type"); };
        } catch (Reject e) { throw e; } catch (Exception e) { throw new Reject("Invalid value for " + col); }
    }
    private static UUID uuid(String s) { try { return UUID.fromString(s); } catch (Exception e) { throw new Reject("Invalid id"); } }
    private static String clip(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }
    private static void ts(String s) { try { OffsetDateTime.parse(s.replace(" ", "T").replaceAll("([+-]\\d\\d)$", "$1:00")); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid timestamp"); } }
    private static String maxTs(String a, String b) { return b.compareTo(a) > 0 ? b : a; }
    @SuppressWarnings("unchecked") private static Map<String, Object> castMap(Map<?, ?> m) { return (Map<String, Object>) m; }
    private static Object parseJson(Object o) { try { return new com.fasterxml.jackson.databind.ObjectMapper().readValue(String.valueOf(o), Map.class); } catch (Exception e) { return Map.of(); } }
}
