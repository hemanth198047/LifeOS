package app.lifeos.common;

import java.sql.Array;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Declarative description of a simple record type: table, writable columns, scope and parent checks.
 * Used by {@link ResourceController} so that plain record modules need no hand-written SQL.
 * Safety properties: every statement is scoped by workspace_id (and user_id for personal data), writable columns are a whitelist,
 * and every foreign key column listed in {@code refs} is verified to belong to the same workspace (and owner) before it is written.
 */
public final class Res {
    public final String table; public final List<String> cols; public final boolean personal; public final String orderBy; public final List<String> required, filters, searchCols;
    public final Map<String, String> refs; public final boolean archivable; public final String extraWhere;
    private Res(Builder b) { table = b.table; cols = b.cols; personal = b.personal; orderBy = b.orderBy; required = b.required; filters = b.filters; refs = b.refs; archivable = b.archivable; searchCols = b.searchCols; extraWhere = b.extraWhere; }
    public static Builder of(String table, String... cols) { return new Builder(table, List.of(cols)); }

    public static final class Builder {
        final String table; final List<String> cols; boolean personal, archivable; String orderBy = "created_at desc", extraWhere = null; List<String> required = List.of(), filters = List.of(), searchCols = List.of(); Map<String, String> refs = Map.of();
        Builder(String t, List<String> c) { table = t; cols = c; }
        public Builder personal() { personal = true; return this; }
        public Builder archivable() { archivable = true; return this; }
        public Builder order(String o) { orderBy = o; return this; }
        public Builder required(String... r) { required = List.of(r); return this; }
        public Builder filters(String... f) { filters = List.of(f); return this; }
        public Builder search(String... s) { searchCols = List.of(s); return this; }
        public Builder refs(String... kv) { Map<String, String> m = new LinkedHashMap<>(); for (int i = 0; i < kv.length; i += 2) m.put(kv[i], kv[i + 1]); refs = m; return this; }
        public Res build() { return new Res(this); }
    }

    // ---- operations ----
    public List<Map<String, Object>> list(JdbcClient jdbc, UUID ws, UUID user, Map<String, String> query) {
        StringBuilder sql = new StringBuilder("select * from " + table + " where workspace_id = :ws"); Map<String, Object> p = new HashMap<>(); p.put("ws", ws);
        if (personal) { sql.append(" and user_id = :u"); p.put("u", user); }
        if (archivable && !"true".equals(query.get("archived"))) sql.append(" and archived_at is null");
        int i = 0;
        for (String f : filters) { String v = query.get(Crud.camel(f)); if (v != null && !v.isBlank()) { sql.append(" and ").append(f).append(" = cast(:f").append(i).append(" as ").append(colType(f)).append(")"); p.put("f" + i++, v); } }
        String q = query.get("q"); if (q != null && !q.isBlank() && !searchCols.isEmpty()) {
            sql.append(" and (").append(String.join(" or ", searchCols.stream().map(c -> c + " ilike :q escape '\\'").toList())).append(")"); p.put("q", "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"); }
        sql.append(" order by ").append(orderBy).append(" limit ").append(Math.min(parse(query.get("limit"), 500), 2000));
        List<Map<String, Object>> rows = Crud.rows(jdbc.sql(sql.toString()).params(p).query().listOfRows());
        for (var r : rows) r.replaceAll((k, v) -> v instanceof Array a ? toList(a) : v);
        return rows;
    }
    public Map<String, Object> get(JdbcClient jdbc, UUID ws, UUID user, UUID id) {
        var rows = list(jdbc, ws, user, Map.of("limit", "2000", "archived", "true")); // reuse scoping; fine for small per-user sets
        return rows.stream().filter(r -> id.equals(r.get("id"))).findFirst().orElseThrow(() -> ApiException.notFound("Record"));
    }
    public UUID create(JdbcClient jdbc, UUID ws, UUID user, Map<String, Object> body) {
        Map<String, Object> b = norm(body); checkRefs(jdbc, ws, user, b);
        Map<String, Object> fixed = new LinkedHashMap<>(); fixed.put("workspace_id", ws); if (personal) fixed.put("user_id", user);
        return Crud.insert(jdbc, table, fixed, cols, b, required.toArray(new String[0]));
    }
    public void update(JdbcClient jdbc, UUID ws, UUID user, UUID id, Map<String, Object> body) {
        Map<String, Object> b = norm(body); checkRefs(jdbc, ws, user, b);
        Map<String, Object> w = new HashMap<>(); w.put("id", id); w.put("ws", ws); String where = "id = :id and workspace_id = :ws";
        if (personal) { where += " and user_id = :u"; w.put("u", user); }
        List<String> c = new ArrayList<>(cols); if (archivable) c.add("archived_at:timestamptz");
        if (Crud.update(jdbc, table, where, w, c, b, null) == 0) throw ApiException.notFound("Record");
    }
    public void delete(JdbcClient jdbc, UUID ws, UUID user, UUID id) {
        String where = "id = ? and workspace_id = ?" + (personal ? " and user_id = ?" : "");
        var st = jdbc.sql("delete from " + table + " where " + where).param(id).param(ws); if (personal) st = st.param(user);
        if (st.update() == 0) throw ApiException.notFound("Record");
    }

    // ---- helpers ----
    private void checkRefs(JdbcClient jdbc, UUID ws, UUID user, Map<String, Object> b) {
        for (var e : refs.entrySet()) {
            Object v = b.get(Crud.camel(e.getKey())); if (v == null || v.toString().isBlank()) continue;
            UUID id; try { id = UUID.fromString(v.toString()); } catch (Exception ex) { throw new ApiException(HttpStatus.BAD_REQUEST, Crud.camel(e.getKey()) + " must be an id"); }
            String t = e.getValue(); boolean parentPersonal = PERSONAL_PARENTS.contains(t);
            Long n = jdbc.sql("select count(*) from " + t + " where id = ? and workspace_id = ?" + (parentPersonal ? " and user_id = ?" : "")).param(id).param(ws).params(parentPersonal ? List.<Object>of(user) : List.of()).query(Long.class).single();
            if (n == 0) throw new ApiException(HttpStatus.BAD_REQUEST, Crud.camel(e.getKey()) + " does not exist in this workspace");
        }
    }
    static final Set<String> PERSONAL_PARENTS = Set.of("contacts", "fin_accounts", "learning_items", "skills", "decks", "documents");
    /** Lists become Postgres array literals; nested JSON is rejected (columns are flat). */
    private static Map<String, Object> norm(Map<String, Object> in) {
        Map<String, Object> out = new HashMap<>();
        for (var e : in.entrySet()) {
            Object v = e.getValue();
            if (v instanceof Collection<?> c) { StringBuilder sb = new StringBuilder("{"); boolean first = true; for (Object o : c) { if (!first) sb.append(','); first = false; sb.append('"').append(String.valueOf(o).replace("\\", "\\\\").replace("\"", "\\\"")).append('"'); } v = sb.append('}').toString(); }
            else if (v instanceof Map) throw new ApiException(HttpStatus.BAD_REQUEST, e.getKey() + " must be a simple value");
            out.put(e.getKey(), v);
        }
        return out;
    }
    private String colType(String col) { return cols.stream().filter(c -> c.startsWith(col + ":")).map(c -> c.substring(col.length() + 1)).findFirst().orElse("text"); }
    private static List<String> toList(Array a) { try { Object o = a.getArray(); List<String> l = new ArrayList<>(); for (Object x : (Object[]) o) l.add(String.valueOf(x)); return l; } catch (Exception e) { return List.of(); } }
    private static int parse(String s, int d) { try { return s == null ? d : Math.max(1, Integer.parseInt(s)); } catch (Exception e) { return d; } }
}
