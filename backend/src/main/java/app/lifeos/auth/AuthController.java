package app.lifeos.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AuthController {
    public record RegisterRequest(@Email @NotBlank String email, @NotBlank @Size(min = 10, max = 128) String password,
                                  @NotBlank @Size(max = 100) String displayName, String timezone, String locale) {}
    public record LoginRequest(@NotBlank String email, @NotBlank String password) {}
    public record RefreshRequest(@NotBlank String refreshToken) {}

    private final AuthService auth;
    public AuthController(AuthService auth) { this.auth = auth; }

    @PostMapping("/auth/register")
    AuthService.Tokens register(@Valid @RequestBody RegisterRequest r) {
        return auth.register(r.email(), r.password(), r.displayName(), r.timezone(), r.locale());
    }

    @PostMapping("/auth/login")
    AuthService.Tokens login(@Valid @RequestBody LoginRequest r) { return auth.login(r.email(), r.password()); }

    @PostMapping("/auth/refresh")
    AuthService.Tokens refresh(@Valid @RequestBody RefreshRequest r) { return auth.refresh(r.refreshToken()); }

    @PostMapping("/auth/logout")
    Map<String, String> logout(@Valid @RequestBody RefreshRequest r) { auth.logout(r.refreshToken()); return Map.of("status", "ok"); }

    @GetMapping("/me")
    Map<String, Object> me(@AuthenticationPrincipal Jwt jwt) { return auth.user(UUID.fromString(jwt.getSubject())); }
}
