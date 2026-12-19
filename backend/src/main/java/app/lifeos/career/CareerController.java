package app.lifeos.career;

import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/**
 * Personal career records: roadmap, goals, achievements, applications, interview prep, networking, portfolio, certifications, review prep.
 * Private to the user. Use a separate workspace per employer/client and keep confidential employer material out of here; this module stores only what you enter.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/career")
public class CareerController extends ResourceController {
    private final UserZone zones;
    private final Map<String, Res> R = Map.of("records", Res.of("career_records", "kind:text", "title:text", "organization:text", "status:text", "on_date:date", "due_date:date", "expires_on:date", "url:text", "body:text")
        .personal().required("kind", "title").filters("kind", "status").search("title", "organization", "body").order("coalesce(on_date, due_date, created_at::date) desc, created_at desc").build());
    public CareerController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { super(jdbc, workspaces); this.zones = zones; }
    @Override protected Map<String, Res> resources() { return R; }

    @GetMapping("/records") List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam Map<String, String> q) { return doList(j, ws, "records", q); }
    @PostMapping("/records") Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) { return doCreate(j, ws, "records", b); }
    @PatchMapping("/records/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody Map<String, Object> b) { doPatch(j, ws, "records", id, b); }
    @DeleteMapping("/records/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) { doDelete(j, ws, "records", id); }

    @GetMapping("/overview")
    Map<String, Object> overview(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate t = zones.today(u); Map<String, Object> o = new LinkedHashMap<>();
        o.put("counts", Crud.rows(jdbc.sql("select kind, count(*) n from career_records where user_id = ? and workspace_id = ? group by 1 order by 1").param(u).param(ws).query().listOfRows()));
        o.put("applications", Crud.rows(jdbc.sql("select coalesce(status,'applied') status, count(*) n from career_records where user_id = ? and workspace_id = ? and kind = 'application' group by 1 order by 2 desc").param(u).param(ws).query().listOfRows()));
        o.put("certificationsExpiring", Crud.rows(jdbc.sql("select id, title, organization, expires_on from career_records where user_id = ? and workspace_id = ? and kind = 'certification' and expires_on between ? and ? order by expires_on").param(u).param(ws).param(t).param(t.plusDays(120)).query().listOfRows()));
        o.put("achievementsThisYear", jdbc.sql("select count(*) from career_records where user_id = ? and workspace_id = ? and kind = 'achievement' and on_date >= ?").param(u).param(ws).param(t.withDayOfYear(1)).query(Long.class).single());
        return o;
    }
}
