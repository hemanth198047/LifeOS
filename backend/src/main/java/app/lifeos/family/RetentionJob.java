package app.lifeos.family;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** ALIVE A11: written retention schedule (docs/DATA_RETENTION.md). Runs daily; keeps short-lived data short-lived. */
@Component
public class RetentionJob {
    private static final Logger log = LoggerFactory.getLogger(RetentionJob.class);
    private final JdbcClient jdbc;
    public RetentionJob(JdbcClient jdbc) { this.jdbc = jdbc; }
    @Scheduled(cron = "${lifeos.retention.cron:0 30 3 * * *}")
    public void run() { run0(); }
    public int run0() {
        int a = jdbc.sql("delete from resource_search_cache where fetched_at < now() - interval '7 days'").update();
        int b = jdbc.sql("delete from room_messages where created_at < now() - interval '180 days'").update();
        int c = jdbc.sql("delete from guardian_invites where expires_at < now()").update() + jdbc.sql("delete from contact_codes where expires_at < now()").update();
        int d = jdbc.sql("delete from room_reports where status = 'reviewed' and created_at < now() - interval '365 days'").update();
        log.info("Retention: search cache {}, room messages {}, expired codes {}, old reviewed reports {}", a, b, c, d); return a + b + c + d;
    }
}
