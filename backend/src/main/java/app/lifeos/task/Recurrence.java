package app.lifeos.task;

import app.lifeos.common.ApiException;
import java.time.LocalDate;
import java.util.Optional;
import net.fortuna.ical4j.model.Recur;

/** RFC 5545 RRULE handling via ical4j (no custom recurrence maths). Dates are floating local dates. */
public final class Recurrence {
    private Recurrence() {}

    public static String normalize(String rrule) {
        if (rrule == null || rrule.isBlank()) return null;
        String r = rrule.trim();
        if (r.regionMatches(true, 0, "RRULE:", 0, 6)) r = r.substring(6);
        try { new Recur<LocalDate>(r); } catch (Exception e) { throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "Invalid recurrence rule"); }
        return r;
    }

    /** First occurrence strictly after {@code after}, anchored on {@code anchor}; empty when the rule is exhausted. */
    public static Optional<LocalDate> next(String rrule, LocalDate anchor, LocalDate after, LocalDate until) {
        Recur<LocalDate> recur = new Recur<>(rrule);
        LocalDate from = after.isBefore(anchor) ? anchor.minusDays(1) : after;
        LocalDate n = recur.getNextDate(anchor, from);
        if (n == null || (until != null && n.isAfter(until))) return Optional.empty();
        return Optional.of(n);
    }
}
