package app.lifeos.planner;

import app.lifeos.workspace.WorkspaceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.*;
import java.util.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class PlannerController {
    public record BlockReq(UUID taskId, String title, @NotNull Instant startAt, @NotNull Instant endAt, Boolean locked) {}
    public record BlockPatch(Instant startAt, Instant endAt, Boolean locked) {}

    private final WorkspaceService workspaces;
    private final PlannerService planner;
    public PlannerController(WorkspaceService workspaces, PlannerService planner) { this.workspaces = workspaces; this.planner = planner; }

    @GetMapping("/me/planning-prefs") Map<String, Object> prefs(@AuthenticationPrincipal Jwt j) { return planner.prefs(uid(j)); }
    @PutMapping("/me/planning-prefs") Map<String, Object> savePrefs(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) { planner.savePrefs(uid(j), b); return planner.prefs(uid(j)); }

    @GetMapping("/workspaces/{ws}/planner/day")
    Map<String, Object> day(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam LocalDate date, @RequestParam(required = false) String tz) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); return planner.day(ws, u, date, zone(u, tz)); }

    /** apply=false returns a preview with reasons; apply=true writes blocks and returns a batchId usable for undo. */
    @PostMapping("/workspaces/{ws}/planner/auto")
    Map<String, Object> auto(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam LocalDate date, @RequestParam(defaultValue = "false") boolean apply, @RequestParam(required = false) String tz) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); return planner.autoPlan(ws, u, date, zone(u, tz), apply, Instant.now()); }

    @PostMapping("/workspaces/{ws}/planner/undo/{batch}")
    Map<String, Object> undo(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID batch) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); return Map.of("removed", planner.undoPlan(ws, u, batch)); }

    @PostMapping("/workspaces/{ws}/planner/blocks")
    Map<String, Object> addBlock(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @Valid @RequestBody BlockReq r) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); return Map.of("id", planner.addBlock(ws, u, r.taskId(), r.title(), r.startAt(), r.endAt(), r.locked() != null && r.locked())); }
    @PatchMapping("/workspaces/{ws}/planner/blocks/{id}")
    void patchBlock(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestBody BlockPatch r) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); planner.updateBlock(ws, u, id, r.startAt(), r.endAt(), r.locked()); }
    @DeleteMapping("/workspaces/{ws}/planner/blocks/{id}")
    void deleteBlock(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) { UUID u = uid(j); workspaces.requireRole(ws, u, "member"); planner.deleteBlock(ws, u, id); }

    @PostMapping("/workspaces/{ws}/planner/rollover")
    Map<String, Object> rollover(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        workspaces.requireRole(ws, uid(j), "member"); return Map.of("moved", planner.rollover(ws, from, to)); }

    @PutMapping("/workspaces/{ws}/planner/notes")
    void notes(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam LocalDate date, @RequestBody Map<String, Object> b) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); planner.saveNote(ws, u, date, b); }
    @PostMapping("/workspaces/{ws}/planner/shutdown")
    Map<String, Object> shutdown(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam LocalDate date, @RequestParam(required = false) String tz) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); return planner.shutdown(ws, u, date, zone(u, tz)); }

    private ZoneId zone(UUID u, String tz) {
        try { return ZoneId.of(tz != null ? tz : (String) planner.prefs(u).get("timezone")); } catch (Exception e) { return ZoneOffset.UTC; }
    }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
