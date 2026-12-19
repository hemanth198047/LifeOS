package app.lifeos.travel;

import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Trips and events (kind = trip | event). No external booking service is required; booking references are just text you store. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/travel")
public class TravelController extends ResourceController {
    static final Map<String, String[]> PACK = Map.of(
        "trip", new String[]{"Passport/ID|documents", "Tickets and bookings|documents", "Phone charger|electronics", "Medicines|health", "Toiletries|health", "Clothes for the weather|clothing", "Money and cards|money", "Travel insurance|documents"},
        "event", new String[]{"Confirm venue|prep", "Send invitations|prep", "Plan the schedule|prep", "Arrange food and drinks|prep", "Confirm guest list|prep", "Set up and clean-up help|prep"});
    private final Map<String, Res> R = Map.of(
        "trips", Res.of("trips", "kind:text", "name:text", "destination:text", "start_date:date", "end_date:date", "timezone:text", "budget:numeric", "currency:char(3)", "status:text", "notes:text").required("name").filters("kind", "status").order("start_date nulls last, created_at desc").build(),
        "items", Res.of("trip_items", "trip_id:uuid", "kind:text", "title:text", "starts_at:timestamptz", "ends_at:timestamptz", "tz:text", "reference:text", "details:text", "cost:numeric", "remind_minutes:int", "sort_order:int").required("tripId", "title").filters("trip_id", "kind").order("starts_at nulls last, sort_order, title").refs("trip_id", "trips").build(),
        "checklist", Res.of("trip_checklist", "trip_id:uuid", "kind:text", "text:text", "category:text", "done:boolean").required("tripId", "text").filters("trip_id", "kind").order("done, category nulls last, text").refs("trip_id", "trips").build(),
        "expenses", Res.of("trip_expenses", "trip_id:uuid", "spent_on:date", "category:text", "amount:numeric", "currency:char(3)", "note:text").required("tripId", "amount").filters("trip_id").order("spent_on desc nulls last").refs("trip_id", "trips").build(),
        "guests", Res.of("trip_guests", "trip_id:uuid", "name:text", "rsvp:text", "notes:text").required("tripId", "name").filters("trip_id").order("name").refs("trip_id", "trips").build());
    public TravelController(JdbcClient jdbc, WorkspaceService workspaces) { super(jdbc, workspaces); }
    @Override protected Map<String, Res> resources() { return R; }

    @GetMapping("/{res}") List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestParam Map<String, String> q) { return doList(j, ws, res, q); }
    @PostMapping("/{res}")
    @Transactional
    Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestBody Map<String, Object> b) {
        Map<String, Object> body = new HashMap<>(b); if (res.equals("trips")) body.put("createdBy", uid(j)); if (body.get("currency") != null) body.put("currency", body.get("currency").toString().toUpperCase());
        Map<String, Object> out = doCreate(j, ws, res, body);
        if (res.equals("trips")) jdbc.sql("update trips set created_by = ? where id = ?").param(uid(j)).param(out.get("id")).update();
        return out; }
    @PatchMapping("/{res}/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id, @RequestBody Map<String, Object> b) { doPatch(j, ws, res, id, b); }
    @DeleteMapping("/{res}/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id) { doDelete(j, ws, res, id); }

    /** Seed the standard packing list (trip) or preparation list (event). */
    @PostMapping("/trips/{id}/seed-checklist")
    @Transactional
    Map<String, Object> seed(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "member");
        String kind = jdbc.sql("select kind from trips where id = ? and workspace_id = ?").param(id).param(ws).query(String.class).optional().orElseThrow(() -> ApiException.notFound("Trip"));
        int n = 0; for (String line : PACK.get(kind)) { String[] p = line.split("\\|"); jdbc.sql("insert into trip_checklist(workspace_id, trip_id, kind, text, category) values (?,?,?,?,?)").param(ws).param(id).param("trip".equals(kind) ? "packing" : "prep").param(p[0]).param(p[1]).update(); n++; }
        return Map.of("added", n);
    }

    /** Budget vs spend (per currency, never converted), item costs, checklist progress, guest RSVPs. */
    @GetMapping("/trips/{id}/summary")
    Map<String, Object> summary(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        workspaces.requireRole(ws, uid(j), "viewer");
        var t = jdbc.sql("select budget, currency from trips where id = ? and workspace_id = ?").param(id).param(ws).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Trip"));
        Map<String, Object> o = new LinkedHashMap<>(); o.put("budget", t.get("budget")); o.put("budgetCurrency", String.valueOf(t.get("currency")).trim());
        o.put("spent", Crud.rows(jdbc.sql("select trim(currency) currency, sum(amount) total from trip_expenses where trip_id = ? and workspace_id = ? group by 1").param(id).param(ws).query().listOfRows()));
        o.put("plannedCosts", jdbc.sql("select coalesce(sum(cost),0) from trip_items where trip_id = ? and workspace_id = ?").param(id).param(ws).query(java.math.BigDecimal.class).single());
        o.put("checklist", Crud.rows(jdbc.sql("select count(*) total, count(*) filter (where done) done from trip_checklist where trip_id = ? and workspace_id = ?").param(id).param(ws).query().listOfRows()).get(0));
        o.put("guests", Crud.rows(jdbc.sql("select rsvp, count(*) n from trip_guests where trip_id = ? and workspace_id = ? group by 1").param(id).param(ws).query().listOfRows()));
        return o;
    }
}
