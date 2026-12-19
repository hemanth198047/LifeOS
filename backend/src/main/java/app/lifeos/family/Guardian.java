package app.lifeos.family;

import app.lifeos.common.ApiException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * ALIVE A11: ceilings set by a linked guardian. With no active link there are no extra limits, so adults and unlinked children are unaffected.
 * Guardian values can only tighten what the app already does for children; they never unlock anything.
 */
public final class Guardian {
    private Guardian() {}
    public record Limits(boolean linked, boolean aiAllowed, Integer aiDailyRequests, boolean gamesAllowed, Integer gamesDailyMinutes, boolean roomsAllowed, boolean contactsOnly, boolean linksAllowed, boolean resourceSearchAllowed) {
        public static Limits none() { return new Limits(false, true, null, true, null, true, false, true, true); }
    }
    public static Limits of(JdbcClient jdbc, UUID child) {
        if (jdbc.sql("select 1 from guardian_links where child_id = ? and status = 'active'").param(child).query().listOfRows().isEmpty()) return Limits.none();
        var r = jdbc.sql("select * from guardian_settings where child_id = ?").param(child).query().listOfRows(); if (r.isEmpty()) return new Limits(true, true, null, true, null, true, false, true, true);
        var x = r.get(0);
        return new Limits(true, (boolean) x.get("ai_allowed"), (Integer) x.get("ai_daily_requests"), (boolean) x.get("games_allowed"), (Integer) x.get("games_daily_minutes"), (boolean) x.get("rooms_allowed"), (boolean) x.get("contacts_only"), (boolean) x.get("links_allowed"), (boolean) x.get("resource_search_allowed"));
    }
    public static boolean isContact(JdbcClient jdbc, UUID child, UUID other) { return !jdbc.sql("select 1 from approved_contacts where child_id = ? and contact_id = ?").param(child).param(other).query().listOfRows().isEmpty(); }
    public static ApiException blocked(String what) { return new ApiException(HttpStatus.FORBIDDEN, "Your guardian has turned " + what + " off. You can ask them to change it."); }
}
