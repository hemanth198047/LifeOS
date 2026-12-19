package app.lifeos.calendar;

import app.lifeos.workspace.WorkspaceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/workspaces/{ws}")
public class CalendarController {
    public record CalReq(@NotBlank @Size(max = 100) String name, @Size(max = 20) String color, String kind, Boolean visible) {}
    public record IcsReq(@NotBlank @Size(max = 5_000_000) String ics, UUID calendarId) {}

    private final WorkspaceService workspaces;
    private final EventService events;
    private final IcsService ics;
    public CalendarController(WorkspaceService workspaces, EventService events, IcsService ics) { this.workspaces = workspaces; this.events = events; this.ics = ics; }

    @GetMapping("/calendars") List<Map<String, Object>> calendars(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) { workspaces.requireRole(ws, uid(j), "viewer"); return events.calendars(ws); }
    @PostMapping("/calendars") Map<String, Object> createCal(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @Valid @RequestBody CalReq r) {
        workspaces.requireRole(ws, uid(j), "member"); return Map.of("id", events.createCalendar(ws, r.name(), r.color(), r.kind())); }
    @PatchMapping("/calendars/{id}") void updateCal(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody CalReq r) {
        workspaces.requireRole(ws, uid(j), "member"); events.updateCalendar(ws, id, r.name(), r.color(), r.visible()); }
    @DeleteMapping("/calendars/{id}") void deleteCal(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) { workspaces.requireRole(ws, uid(j), "admin"); events.deleteCalendar(ws, id); }

    /** Expanded occurrences in [from, to) — ISO instants. */
    @GetMapping("/calendar/occurrences")
    List<Map<String, Object>> occurrences(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam Instant from, @RequestParam Instant to) {
        workspaces.requireRole(ws, uid(j), "viewer"); return events.expand(ws, from, to); }

    @GetMapping("/calendar/conflicts")
    List<Map<String, Object>> conflicts(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam Instant start, @RequestParam Instant end, @RequestParam(required = false) UUID excludeEventId) {
        workspaces.requireRole(ws, uid(j), "viewer"); return events.conflicts(ws, start, end, excludeEventId); }

    @PostMapping("/events") Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @Valid @RequestBody EventRequest r) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); return Map.of("id", events.create(ws, u, r)); }
    @GetMapping("/events/{id}") Map<String, Object> get(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) { workspaces.requireRole(ws, uid(j), "viewer"); return events.get(ws, id); }
    @PutMapping("/events/{id}") void update(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @Valid @RequestBody EventRequest r) {
        workspaces.requireRole(ws, uid(j), "member"); events.update(ws, id, r); }
    @DeleteMapping("/events/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) { workspaces.requireRole(ws, uid(j), "member"); events.delete(ws, id); }
    @PostMapping("/events/{id}/cancel-occurrence") void cancel(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam LocalDate date) {
        workspaces.requireRole(ws, uid(j), "member"); events.cancelOccurrence(ws, id, date); }

    @PostMapping("/calendar/import/preview") Map<String, Object> preview(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @Valid @RequestBody IcsReq r) {
        workspaces.requireRole(ws, uid(j), "member"); return ics.preview(ws, r.ics()); }
    @PostMapping("/calendar/import") Map<String, Object> importIcs(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @Valid @RequestBody IcsReq r) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); return ics.importIcs(ws, u, r.calendarId(), r.ics()); }
    @PostMapping("/calendar/import/{batch}/rollback") Map<String, Object> rollback(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID batch) {
        workspaces.requireRole(ws, uid(j), "member"); return Map.of("removed", ics.rollback(ws, batch)); }
    @GetMapping(value = "/calendar/export.ics", produces = "text/calendar")
    ResponseEntity<String> export(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) UUID calendarId) {
        workspaces.requireRole(ws, uid(j), "viewer");
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=lifeos.ics").body(ics.export(ws, calendarId)); }

    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
