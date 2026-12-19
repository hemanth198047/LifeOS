package app.lifeos.common;

import java.util.*;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Small whitelist-driven insert/update helper for plain CRUD resources. Columns are declared as "name:sqltype"; request keys are the camelCase of the column.
 * Values are bound as text and cast in SQL, so dates/uuids/numerics are validated by Postgres and bad input becomes a 400 (see ApiExceptionHandler).
 */
public final class Crud {
    private Crud() {}
    private static final Pattern CAMEL = Pattern.compile("_([a-z])");

    public static String camel(String snake) { var m = CAMEL.matcher(snake); return m.replaceAll(r -> r.group(1).toUpperCase()); }
    public static String snake(String camel) { return camel.replaceAll("([A-Z])", "_$1").toLowerCase(); }

    /** Row keys snake_case -> camelCase (JSON-friendly). */
    public static List<Map<String, Object>> rows(List<Map<String, Object>> in) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : in) { var m = new LinkedHashMap<String, Object>(); r.forEach((k, v) -> m.put(camel(k), v)); out.add(m); }
        return out;
    }

    public static UUID insert(JdbcClient jdbc, String table, Map<String, Object> fixed, List<String> cols, Map<String, Object> body, String... required) {
        for (String r : required) { Object v = body.get(r); if (v == null || v.toString().isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, r + " is required"); }
        List<String> names = new ArrayList<>(), exprs = new ArrayList<>(); Map<String, Object> params = new LinkedHashMap<>();
        int i = 0;
        for (var e : fixed.entrySet()) { names.add(e.getKey()); exprs.add(":f" + i); params.put("f" + i++, e.getValue()); }
        for (String c : cols) {
            String[] p = c.split(":"); String key = camel(p[0]);
            if (!body.containsKey(key)) continue;
            names.add(p[0]); exprs.add("cast(:c" + i + " as " + p[1] + ")"); params.put("c" + i++, str(body.get(key)));
        }
        return jdbc.sql("insert into " + table + "(" + String.join(",", names) + ") values (" + String.join(",", exprs) + ") returning id").params(params).query(UUID.class).single();
    }

    /** Update only the provided columns; returns affected rows. {@code where} uses :id plus any extra named params. */
    public static int update(JdbcClient jdbc, String table, String where, Map<String, Object> whereParams, List<String> cols, Map<String, Object> body, String extraSet) {
        List<String> sets = new ArrayList<>(); Map<String, Object> params = new LinkedHashMap<>(whereParams); int i = 0;
        for (String c : cols) {
            String[] p = c.split(":"); String key = camel(p[0]);
            if (!body.containsKey(key)) continue;
            Object v = body.get(key);
            if (v == null && p[0].equals("title") ) continue;
            sets.add(p[0] + " = cast(:c" + i + " as " + p[1] + ")"); params.put("c" + i++, str(v));
        }
        if (extraSet != null) sets.add(extraSet);
        if (sets.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Nothing to update");
        return jdbc.sql("update " + table + " set " + String.join(", ", sets) + " where " + where).params(params).update();
    }

    private static String str(Object v) { return v == null || (v instanceof String s && s.isBlank()) ? null : v.toString(); }
}
