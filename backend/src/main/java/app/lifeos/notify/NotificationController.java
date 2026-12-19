package app.lifeos.notify;

import java.util.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/me/notifications")
public class NotificationController {
    private final NotificationService svc;
    public NotificationController(NotificationService svc) { this.svc = svc; }

    @GetMapping Map<String, Object> list(@AuthenticationPrincipal Jwt j, @RequestParam(defaultValue = "false") boolean unreadOnly) {
        var items = svc.due(uid(j), unreadOnly);
        return Map.of("items", items, "unread", items.stream().filter(m -> m.get("readAt") == null).count()); }
    @PostMapping("/{id}/read") void read(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) { svc.markRead(uid(j), id); }
    @PostMapping("/read-all") void readAll(@AuthenticationPrincipal Jwt j) { svc.markAllRead(uid(j)); }
    @PostMapping("/{id}/snooze") void snooze(@AuthenticationPrincipal Jwt j, @PathVariable UUID id, @RequestParam(defaultValue = "10") int minutes) { svc.snooze(uid(j), id, Math.max(1, Math.min(minutes, 1440))); }
    private static UUID uid(Jwt j) { return UUID.fromString(j.getSubject()); }
}
