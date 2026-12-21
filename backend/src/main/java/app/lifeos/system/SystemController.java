package app.lifeos.system;

import java.time.Instant;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public, non-sensitive system info used by the web shell and ops checks. */
@RestController
@RequestMapping("/api/v1/system")
public class SystemController {
    private final JdbcTemplate jdbc;
    private final String productName;

    public SystemController(JdbcTemplate jdbc, @Value("${lifeos.product-name:Livoriyo}") String productName) {
        this.jdbc = jdbc;
        this.productName = productName;
    }

    @GetMapping("/info")
    public Map<String, Object> info() {
        String schemaVersion = jdbc.queryForObject(
            "select coalesce((select version from flyway_schema_history where success and version is not null order by installed_rank desc limit 1), '0')", String.class);
        return Map.of(
            "product", productName,
            "tagline", "Organize Your Day. Transform Your Life.",
            "schemaVersion", schemaVersion,
            "serverTimeUtc", Instant.now().toString());
    }
}
