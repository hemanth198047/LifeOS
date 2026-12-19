package app.lifeos.relationship;

import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Stream;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Personal contacts. Private to the signed-in user. Nothing is scraped or auto-sent; imports are explicit CSV uploads. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/people")
public class RelationshipController extends ResourceController {
    private final UserZone zones;
    private final Map<String, Res> R = Map.of(
        "contacts", Res.of("contacts", "name:text", "category:text", "organization:text", "email:text", "phone:text", "birthday:date", "anniversary:date", "tags:text[]", "notes:text", "gift_ideas:text", "reconnect_every_days:int", "last_contacted:date")
            .personal().archivable().required("name").search("name", "organization", "email", "notes").filters("category").order("name").build(),
        "dates", Res.of("contact_dates", "contact_id:uuid", "label:text", "on_date:date", "yearly:boolean").personal().required("contactId", "label", "onDate").filters("contact_id").order("on_date").refs("contact_id", "contacts").build(),
        "interactions", Res.of("interactions", "contact_id:uuid", "on_date:date", "kind:text", "note:text", "follow_up:text", "follow_up_due:date", "follow_up_done:boolean").personal().required("contactId", "onDate").filters("contact_id").order("on_date desc").refs("contact_id", "contacts").build());
    public RelationshipController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { super(jdbc, workspaces); this.zones = zones; }
    @Override protected Map<String, Res> resources() { return R; }

    @GetMapping("/{res}") List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestParam Map<String, String> q) { return doList(j, ws, res, q); }
    @PostMapping("/{res}") Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestBody Map<String, Object> b) {
        var out = doCreate(j, ws, res, b);
        if ("interactions".equals(res) && b.get("contactId") != null) jdbc.sql("update contacts set last_contacted = greatest(coalesce(last_contacted, ?::date), ?::date) where id = ? and user_id = ?").param(String.valueOf(b.get("onDate"))).param(String.valueOf(b.get("onDate"))).param(UUID.fromString(b.get("contactId").toString())).param(uid(j)).update();
        return out; }
    @PatchMapping("/{res}/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id, @RequestBody Map<String, Object> b) { doPatch(j, ws, res, id, b); }
    @DeleteMapping("/{res}/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id) { doDelete(j, ws, res, id); }

    /** Birthdays, anniversaries, custom dates, open follow-ups and people to reconnect with. */
    @GetMapping("/upcoming")
    Map<String, Object> upcoming(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(defaultValue = "30") int days) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate t = zones.today(u), to = t.plusDays(Math.max(1, Math.min(days, 365)));
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("dates", Crud.rows(jdbc.sql("""
            select * from (
              select c.id contact_id, c.name, 'Birthday' label, c.birthday d from contacts c where c.user_id = :u and c.workspace_id = :ws and c.archived_at is null and c.birthday is not null
              union all select c.id, c.name, 'Anniversary', c.anniversary from contacts c where c.user_id = :u and c.workspace_id = :ws and c.archived_at is null and c.anniversary is not null
              union all select c.id, c.name, x.label, x.on_date from contact_dates x join contacts c on c.id = x.contact_id where x.user_id = :u and x.workspace_id = :ws and c.archived_at is null) a
            cross join lateral (select case when extract(month from d) = 2 and extract(day from d) = 29 then make_date(extract(year from :t::date)::int, 2, 28) else make_date(extract(year from :t::date)::int, extract(month from d)::int, extract(day from d)::int) end nxt) n
            where n.nxt between :t and :to order by n.nxt""").param("u", u).param("ws", ws).param("t", t).param("to", to).query().listOfRows()));
        o.put("followUps", Crud.rows(jdbc.sql("select i.id, i.contact_id, c.name, i.follow_up, i.follow_up_due from interactions i join contacts c on c.id = i.contact_id where i.user_id = ? and i.workspace_id = ? and i.follow_up is not null and not i.follow_up_done order by i.follow_up_due nulls last limit 50").param(u).param(ws).query().listOfRows()));
        o.put("reconnect", Crud.rows(jdbc.sql("select id, name, last_contacted, reconnect_every_days from contacts where user_id = ? and workspace_id = ? and archived_at is null and reconnect_every_days is not null and coalesce(last_contacted, created_at::date) + reconnect_every_days <= ? order by coalesce(last_contacted, created_at::date)").param(u).param(ws).param(t).query().listOfRows()));
        return o;
    }

    @GetMapping(value = "/export.csv", produces = "text/csv")
    ResponseEntity<String> export(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); StringBuilder sb = new StringBuilder("name,category,organization,email,phone,birthday,anniversary,notes\n");
        for (var r : jdbc.sql("select name, category, organization, email, phone, birthday, anniversary, notes from contacts where user_id = ? and workspace_id = ? and archived_at is null order by name").param(u).param(ws).query().listOfRows())
            sb.append(String.join(",", Stream.of("name", "category", "organization", "email", "phone", "birthday", "anniversary", "notes").map(k -> Csv.cell(r.get(k))).toList())).append('\n');
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=contacts.csv").header("X-Content-Type-Options", "nosniff").body(sb.toString());
    }

    /** CSV import (header: name,category,organization,email,phone,birthday,anniversary,notes). Invalid dates are skipped per row, not fatal. */
    @PostMapping("/import")
    Map<String, Object> importCsv(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, String> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); String text = b.getOrDefault("csv", ""); if (text.length() > 2_000_000) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "File too large");
        List<List<String>> rows = Csv.parse(text); if (rows.size() < 2) throw new ApiException(HttpStatus.BAD_REQUEST, "CSV needs a header and at least one row");
        List<String> head = rows.get(0).stream().map(h -> h.trim().toLowerCase()).toList(); if (!head.contains("name")) throw new ApiException(HttpStatus.BAD_REQUEST, "CSV needs a 'name' column");
        int ok = 0, bad = 0;
        for (var row : rows.subList(1, Math.min(rows.size(), 5001))) {
            Map<String, Object> m = new HashMap<>(); for (int i = 0; i < head.size() && i < row.size(); i++) if (!row.get(i).isBlank()) m.put(Crud.camel(head.get(i)), row.get(i).trim());
            m.keySet().retainAll(Set.of("name", "category", "organization", "email", "phone", "birthday", "anniversary", "notes"));
            if (!m.containsKey("name")) { bad++; continue; }
            try { R.get("contacts").create(jdbc, ws, u, m); ok++; } catch (Exception e) { bad++; }
        }
        return Map.of("imported", ok, "skipped", bad);
    }
}
