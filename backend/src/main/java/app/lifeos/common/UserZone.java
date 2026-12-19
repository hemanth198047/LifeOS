package app.lifeos.common;

import java.time.*;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** The user's time zone for "what day is it for them": planning preference if set, else the zone captured at registration, else UTC. */
@Component
public class UserZone {
    private final JdbcClient jdbc;
    public UserZone(JdbcClient jdbc) { this.jdbc = jdbc; }

    public ZoneId of(UUID user) {
        try {
            String z = jdbc.sql("select coalesce(p.timezone, u.timezone) from users u left join planning_prefs p on p.user_id = u.id where u.id = ?").param(user).query(String.class).optional().orElse("UTC");
            return ZoneId.of(z == null ? "UTC" : z);
        } catch (Exception e) { return ZoneOffset.UTC; }
    }
    public LocalDate today(UUID user) { return LocalDate.now(of(user)); }
}
