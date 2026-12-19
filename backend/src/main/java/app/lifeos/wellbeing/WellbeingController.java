package app.lifeos.wellbeing;

import app.lifeos.common.ApiException;
import app.lifeos.common.Crud;
import app.lifeos.common.UserZone;
import app.lifeos.workspace.WorkspaceService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Optional wellness tracking and Wheel of Life. Descriptive only: trends and associations, never diagnoses or causal claims. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/wellbeing")
public class WellbeingController {
    static final String[][] BUILTIN = {{"mood", "Mood", "", "1", "5"}, {"energy", "Energy", "", "1", "5"}, {"stress", "Stress", "", "1", "5"}, {"sleep", "Sleep", "h", "0", "14"}, {"exercise", "Exercise", "min", "0", "300"},
        {"water", "Water", "glasses", "0", "20"}, {"meditation", "Meditation", "min", "0", "180"}, {"rest", "Personal rest", "min", "0", "480"}, {"screen", "Screen time", "h", "0", "16"}, {"workload", "Workload", "", "1", "5"}};
    public static final List<String> WHEEL = List.of("career", "finances", "family", "relationships", "health", "learning", "recreation", "growth", "spirituality");
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final UserZone zones;
    public WellbeingController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { this.jdbc = jdbc; this.workspaces = workspaces; this.zones = zones; }

    @Transactional
    List<Map<String, Object>> metrics(UUID ws, UUID u) {
        if (jdbc.sql("select count(*) from wellness_metrics where user_id = ? and workspace_id = ?").param(u).param(ws).query(Long.class).single() == 0)
            for (String[] m : BUILTIN) jdbc.sql("insert into wellness_metrics(user_id, workspace_id, code, name, unit, min_value, max_value) values (?,?,?,?,nullif(?,''),cast(? as numeric),cast(? as numeric)) on conflict do nothing").param(u).param(ws).param(m[0]).param(m[1]).param(m[2]).param(m[3]).param(m[4]).update();
        return Crud.rows(jdbc.sql("select id, code, name, unit, min_value, max_value from wellness_metrics where user_id = ? and workspace_id = ? and archived_at is null order by code is null, name").param(u).param(ws).query().listOfRows());
    }

    @GetMapping("/metrics") List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) { UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); return metrics(ws, u); }
    @PostMapping("/metrics") Map<String, Object> add(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        return Map.of("id", Crud.insert(jdbc, "wellness_metrics", Map.of("user_id", u, "workspace_id", ws), List.of("name:text", "unit:text", "min_value:numeric", "max_value:numeric"), b, "name")); }
    @DeleteMapping("/metrics/{id}") void archive(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); jdbc.sql("update wellness_metrics set archived_at = now() where id = ? and user_id = ? and workspace_id = ?").param(id).param(u).param(ws).update(); }

    @PutMapping("/logs")
    void log(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        UUID m = UUID.fromString(String.valueOf(b.get("metricId"))); BigDecimal v = new BigDecimal(String.valueOf(b.get("value")));
        LocalDate d = b.get("date") == null ? zones.today(u) : LocalDate.parse(b.get("date").toString());
        var meta = jdbc.sql("select min_value, max_value from wellness_metrics where id = ? and user_id = ? and workspace_id = ?").param(m).param(u).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Metric"));
        if (v.compareTo((BigDecimal) meta.get("min_value")) < 0 || v.compareTo((BigDecimal) meta.get("max_value")) > 0) throw new ApiException(HttpStatus.BAD_REQUEST, "Value must be between " + meta.get("min_value") + " and " + meta.get("max_value"));
        if (d.isAfter(zones.today(u).plusDays(1))) throw new ApiException(HttpStatus.BAD_REQUEST, "Cannot log future days");
        jdbc.sql("insert into wellness_logs(metric_id, log_date, value) values (?,?,?) on conflict (metric_id, log_date) do update set value = excluded.value").param(m).param(d).param(v).update(); }
    @DeleteMapping("/logs") void unlog(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam UUID metricId, @RequestParam LocalDate date) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        jdbc.sql("delete from wellness_logs where metric_id = ? and log_date = ? and metric_id in (select id from wellness_metrics where user_id = ? and workspace_id = ?)").param(metricId).param(date).param(u).param(ws).update(); }

    @GetMapping("/day")
    List<Map<String, Object>> day(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) LocalDate date) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate d = date != null ? date : zones.today(u); var ms = metrics(ws, u);
        for (var m : ms) m.put("value", jdbc.sql("select value from wellness_logs where metric_id = ? and log_date = ?").param(m.get("id")).param(d).query(BigDecimal.class).optional().orElse(null));
        return ms; }

    /** Per-metric daily series with averages; the second half of the window is compared with the first as a plain description. */
    @GetMapping("/trends")
    List<Map<String, Object>> trends(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "30") int days) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); int n = Math.max(7, Math.min(days, 365)); LocalDate to = zones.today(u), from = to.minusDays(n - 1);
        List<Map<String, Object>> out = new ArrayList<>();
        for (var m : metrics(ws, u)) {
            var pts = Crud.rows(jdbc.sql("select log_date, value from wellness_logs where metric_id = ? and log_date between ? and ? order by 1").param(m.get("id")).param(from).param(to).query().listOfRows());
            if (pts.isEmpty()) continue;
            double avg = pts.stream().mapToDouble(p -> ((BigDecimal) p.get("value")).doubleValue()).average().orElse(0);
            LocalDate mid = from.plusDays(n / 2); List<Double> a = new ArrayList<>(), b = new ArrayList<>();
            for (var p : pts) (((java.sql.Date) p.get("logDate")).toLocalDate().isBefore(mid) ? a : b).add(((BigDecimal) p.get("value")).doubleValue());
            String change = a.size() >= 3 && b.size() >= 3 ? describe(a.stream().mapToDouble(x -> x).average().orElse(0), b.stream().mapToDouble(x -> x).average().orElse(0)) : null;
            out.add(Map.of("metric", m, "points", pts, "average", Math.round(avg * 10) / 10.0, "entries", pts.size(), "change", change == null ? "" : change)); }
        return out; }
    private static String describe(double first, double second) { double d = second - first, rel = first == 0 ? 0 : Math.abs(d) / Math.abs(first); return rel < 0.1 ? "about the same as the earlier half" : d > 0 ? "higher than the earlier half" : "lower than the earlier half"; }

    /** Possible associations between metrics (Pearson r on shared days). Descriptive only. */
    @GetMapping("/associations")
    List<Map<String, Object>> associations(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate to = zones.today(u), from = to.minusDays(89); var ms = metrics(ws, u);
        Map<Object, Map<LocalDate, Double>> series = new HashMap<>();
        for (var m : ms) { Map<LocalDate, Double> s = new HashMap<>(); jdbc.sql("select log_date, value from wellness_logs where metric_id = ? and log_date between ? and ?").param(m.get("id")).param(from).param(to).query().listOfRows()
            .forEach(r -> s.put(((java.sql.Date) r.get("log_date")).toLocalDate(), ((BigDecimal) r.get("value")).doubleValue())); series.put(m.get("id"), s); }
        List<Map<String, Object>> out = new ArrayList<>();
        for (int i = 0; i < ms.size(); i++) for (int k = i + 1; k < ms.size(); k++) {
            var a = series.get(ms.get(i).get("id")); var b = series.get(ms.get(k).get("id")); List<double[]> pairs = new ArrayList<>();
            for (var e : a.entrySet()) if (b.containsKey(e.getKey())) pairs.add(new double[]{e.getValue(), b.get(e.getKey())});
            Double r = pairs.size() >= 14 ? pearson(pairs) : null;
            if (r != null && Math.abs(r) >= 0.4) out.add(Map.of("a", ms.get(i).get("name"), "b", ms.get(k).get("name"), "r", Math.round(r * 100) / 100.0, "days", pairs.size(),
                "text", ms.get(i).get("name") + " and " + ms.get(k).get("name") + " have tended to " + (r > 0 ? "rise and fall together" : "move in opposite directions") + " on the days you logged both. This is an observation, not a cause.")); }
        out.sort(Comparator.comparingDouble(m -> -Math.abs((Double) m.get("r")))); return out; }
    static Double pearson(List<double[]> p) {
        double mx = p.stream().mapToDouble(x -> x[0]).average().orElse(0), my = p.stream().mapToDouble(x -> x[1]).average().orElse(0), sxy = 0, sxx = 0, syy = 0;
        for (double[] x : p) { sxy += (x[0] - mx) * (x[1] - my); sxx += (x[0] - mx) * (x[0] - mx); syy += (x[1] - my) * (x[1] - my); }
        return sxx == 0 || syy == 0 ? null : sxy / Math.sqrt(sxx * syy); }

    // ---- Wheel of Life ----
    @GetMapping("/wheel") Map<String, Object> wheel(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        return Map.of("areas", WHEEL, "snapshots", Crud.rows(jdbc.sql("select id, taken_on, scores::text scores, note from wheel_snapshots where user_id = ? and workspace_id = ? order by taken_on desc limit 24").param(u).param(ws).query().listOfRows())); }
    @PostMapping("/wheel") void snapshot(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        if (!(b.get("scores") instanceof Map<?, ?> sc)) throw new ApiException(HttpStatus.BAD_REQUEST, "scores required");
        Map<String, Integer> clean = new LinkedHashMap<>();
        for (String a : WHEEL) { Object v = sc.get(a); int n = v instanceof Number x ? x.intValue() : -1; if (n < 1 || n > 10) throw new ApiException(HttpStatus.BAD_REQUEST, "Score for " + a + " must be 1-10"); clean.put(a, n); }
        String json; try { json = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(clean); } catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "Bad scores"); }
        jdbc.sql("insert into wheel_snapshots(user_id, workspace_id, taken_on, scores, note) values (?,?,?,cast(? as jsonb),?) on conflict (user_id, workspace_id, taken_on) do update set scores = excluded.scores, note = excluded.note")
            .param(u).param(ws).param(zones.today(u)).param(json).param(b.get("note")).update(); }

    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
