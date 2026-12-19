package app.lifeos.auth;

import app.lifeos.common.ApiException;
import app.lifeos.workspace.WorkspaceService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    public record Tokens(String accessToken, String refreshToken, long expiresInSeconds, Map<String, Object> user) {}

    private static final SecureRandom RNG = new SecureRandom();
    private final JdbcClient jdbc;
    private final PasswordEncoder encoder;
    private final JwtEncoder jwt;
    private final WorkspaceService workspaces;
    private final long accessMinutes;
    private final long refreshDays;

    public AuthService(JdbcClient jdbc, PasswordEncoder encoder, JwtEncoder jwt, WorkspaceService workspaces,
                       @Value("${lifeos.access-token-minutes}") long accessMinutes,
                       @Value("${lifeos.refresh-token-days}") long refreshDays) {
        this.jdbc = jdbc; this.encoder = encoder; this.jwt = jwt; this.workspaces = workspaces;
        this.accessMinutes = accessMinutes; this.refreshDays = refreshDays;
    }

    @Transactional
    public Tokens register(String email, String password, String displayName, String timezone, String locale) {
        String normalized = email.trim().toLowerCase();
        if (jdbc.sql("select count(*) from users where lower(email) = ?").param(normalized).query(Long.class).single() > 0) {
            throw ApiException.conflict("An account with this email already exists");
        }
        UUID id = jdbc.sql("""
            insert into users(email, password_hash, display_name, timezone, locale)
            values (?, ?, ?, ?, ?) returning id""")
            .param(normalized).param(encoder.encode(password)).param(displayName.trim())
            .param(blankTo(timezone, "UTC")).param(blankTo(locale, "en"))
            .query(UUID.class).single();
        workspaces.createPersonalWorkspace(id);
        return issue(id, UUID.randomUUID());
    }

    @Transactional
    public Tokens login(String email, String password) {
        var row = jdbc.sql("select id, password_hash from users where lower(email) = ?")
            .param(email.trim().toLowerCase()).query().listOfRows().stream().findFirst();
        // Same message for unknown user and wrong password; always run a hash comparison.
        String hash = row.map(r -> (String) r.get("password_hash")).orElse("$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
        boolean ok = encoder.matches(password, hash) && row.isPresent();
        if (!ok) throw ApiException.unauthorized("Invalid email or password");
        return issue((UUID) row.get().get("id"), UUID.randomUUID());
    }

    /** Rotates the refresh token. Presenting an already-used token revokes the whole token family. */
    @Transactional
    public Tokens refresh(String refreshToken) {
        var row = jdbc.sql("select id, user_id, family_id, expires_at, revoked_at from refresh_tokens where token_hash = ?")
            .param(hash(refreshToken)).query().listOfRows().stream().findFirst()
            .orElseThrow(() -> ApiException.unauthorized("Invalid refresh token"));
        UUID family = (UUID) row.get("family_id");
        if (row.get("revoked_at") != null) {
            revokeFamily(family); // reuse detected
            throw ApiException.unauthorized("Refresh token reuse detected; please sign in again");
        }
        if (((java.sql.Timestamp) row.get("expires_at")).toInstant().isBefore(Instant.now())) {
            throw ApiException.unauthorized("Refresh token expired");
        }
        jdbc.sql("update refresh_tokens set revoked_at = now() where id = ?").param(row.get("id")).update();
        return issue((UUID) row.get("user_id"), family);
    }

    @Transactional
    public void logout(String refreshToken) {
        jdbc.sql("""
            update refresh_tokens set revoked_at = now()
            where family_id = (select family_id from refresh_tokens where token_hash = ?)""")
            .param(hash(refreshToken)).update();
    }

    public Map<String, Object> user(UUID id) {
        return jdbc.sql("select id, email, display_name, locale, timezone, email_verified from users where id = ?")
            .param(id).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("User"));
    }

    private Tokens issue(UUID userId, UUID family) {
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder().subject(userId.toString()).issuedAt(now)
            .expiresAt(now.plus(Duration.ofMinutes(accessMinutes))).issuer("lifeos").build();
        String access = jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        byte[] raw = new byte[32]; RNG.nextBytes(raw);
        String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        jdbc.sql("insert into refresh_tokens(user_id, family_id, token_hash, expires_at) values (?, ?, ?, ?)")
            .param(userId).param(family).param(hash(refresh))
            .param(java.sql.Timestamp.from(now.plus(Duration.ofDays(refreshDays)))).update();
        return new Tokens(access, refresh, accessMinutes * 60, user(userId));
    }

    private void revokeFamily(UUID family) {
        jdbc.sql("update refresh_tokens set revoked_at = coalesce(revoked_at, now()) where family_id = ?").param(family).update();
    }

    private static String hash(String token) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }

    private static String blankTo(String v, String d) { return v == null || v.isBlank() ? d : v.trim(); }
}
