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
    private final boolean registrationOpen;

    public AuthService(JdbcClient jdbc, PasswordEncoder encoder, JwtEncoder jwt, WorkspaceService workspaces,
                       @Value("${lifeos.access-token-minutes}") long accessMinutes,
                       @Value("${lifeos.refresh-token-days}") long refreshDays,
                       @Value("${lifeos.registration-open:true}") boolean registrationOpen) {
        this.registrationOpen = registrationOpen;
        this.jdbc = jdbc; this.encoder = encoder; this.jwt = jwt; this.workspaces = workspaces;
        this.accessMinutes = accessMinutes; this.refreshDays = refreshDays;
    }

    @Transactional
    public Tokens register(String email, String password, String displayName, String timezone, String locale) {
        String normalized = email.trim().toLowerCase();
        long existing = jdbc.sql("select count(*) from users").query(Long.class).single();
        if (existing > 0 && !registrationOpen) throw new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "Registration is closed on this server. Ask the administrator for an account.");
        if (jdbc.sql("select count(*) from users where lower(email) = ?").param(normalized).query(Long.class).single() > 0) {
            throw ApiException.conflict("An account with this email already exists");
        }
        UUID id = jdbc.sql("""
            insert into users(email, password_hash, display_name, timezone, locale)
            values (?, ?, ?, ?, ?) returning id""")
            .param(normalized).param(encoder.encode(password)).param(displayName.trim())
            .param(blankTo(timezone, "UTC")).param(blankTo(locale, "en"))
            .query(UUID.class).single();
        if (existing == 0) jdbc.sql("update users set is_admin = true where id = ?").param(id).update();
        workspaces.createPersonalWorkspace(id);
        return issue(id, UUID.randomUUID());
    }

    // Brute-force guard: 8 failures per email in 15 minutes lock sign-in for that window (per instance, in memory).
    private static final java.util.concurrent.ConcurrentHashMap<String, long[]> FAILS = new java.util.concurrent.ConcurrentHashMap<>();
    private void throttle(String who) {
        long[] f = FAILS.get(who); long now = System.currentTimeMillis();
        if (f != null && now - f[1] > 900_000) { FAILS.remove(who); return; }
        if (f != null && f[0] >= 8) throw new ApiException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS, "Too many failed sign-in attempts. Try again in a few minutes.");
    }
    private void failed(String who) { if (FAILS.size() > 10000) FAILS.clear(); FAILS.merge(who, new long[]{1, System.currentTimeMillis()}, (a, b) -> new long[]{a[0] + 1, a[1]}); }

    @Transactional
    public Tokens login(String email, String password) {
        String who = email.trim().toLowerCase(); throttle(who);
        var row = jdbc.sql("select id, password_hash, disabled_at from users where lower(email) = ?")
            .param(who).query().listOfRows().stream().findFirst();
        // Same message for unknown user and wrong password; always run a hash comparison.
        String hash = row.map(r -> (String) r.get("password_hash")).orElse("$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
        boolean ok = encoder.matches(password, hash) && row.isPresent();
        if (!ok) { failed(who); throw ApiException.unauthorized("Invalid email or password"); }
        if (row.get().get("disabled_at") != null) throw ApiException.forbidden("This account has been disabled by the administrator");
        FAILS.remove(who);
        return issue((UUID) row.get().get("id"), UUID.randomUUID());
    }

    /** Checks another person's email and password without signing them in (used when an adult confirms something on a child's screen). */
    public UUID verify(String email, String password, String attemptsKey) {
        String who = email.trim().toLowerCase(); throttle(attemptsKey); throttle(who);
        var row = jdbc.sql("select id, password_hash from users where lower(email) = ? and disabled_at is null").param(who).query().listOfRows().stream().findFirst();
        String hash = row.map(r -> (String) r.get("password_hash")).orElse("$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
        boolean ok = encoder.matches(password, hash) && row.isPresent();
        if (!ok) { failed(attemptsKey); failed(who); throw ApiException.forbidden("That email and password did not match"); }
        FAILS.remove(who); FAILS.remove(attemptsKey);
        return (UUID) row.get().get("id");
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
        if (jdbc.sql("select count(*) from users where id = ? and disabled_at is not null").param(row.get("user_id")).query(Long.class).single() > 0) { revokeFamily(family); throw ApiException.forbidden("This account has been disabled by the administrator"); }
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
