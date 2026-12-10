package app.contador.auth;

import app.contador.auth.AuthService.Session;
import app.contador.config.AppProperties;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.Arrays;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    public static final String ACCESS_COOKIE = "access_token";
    public static final String REFRESH_COOKIE = "refresh_token";
    private static final String REFRESH_PATH = "/api/v1/auth";

    public record Credentials(String email, String password, String language) {}
    public record EmailRequest(String email) {}
    public record TokenRequest(String token) {}
    public record ResetRequest(String token, String newPassword) {}
    public record UserDto(String id, String email, boolean emailVerified) {}

    private final AuthService auth;
    private final AppProperties props;

    public AuthController(AuthService auth, AppProperties props) {
        this.auth = auth;
        this.props = props;
    }

    @PostMapping("/register")
    ResponseEntity<UserDto> register(@RequestBody Credentials body, HttpServletRequest req, HttpServletResponse res) {
        Session s = auth.register(body.email(), body.password(), body.language(), req.getRemoteAddr());
        setCookies(res, s);
        return ResponseEntity.status(HttpStatus.CREATED).body(dto(s));
    }

    @PostMapping("/login")
    UserDto login(@RequestBody Credentials body, HttpServletRequest req, HttpServletResponse res) {
        Session s = auth.login(body.email(), body.password(), req.getRemoteAddr());
        setCookies(res, s);
        return dto(s);
    }

    @PostMapping("/refresh")
    UserDto refresh(HttpServletRequest req, HttpServletResponse res) {
        Session s = auth.refresh(cookie(req, REFRESH_COOKIE));
        setCookies(res, s);
        return dto(s);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest req, HttpServletResponse res) {
        auth.logout(cookie(req, REFRESH_COOKIE));
        clearCookies(res);
    }

    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void forgot(@RequestBody EmailRequest body, HttpServletRequest req) {
        auth.forgotPassword(body.email(), req.getRemoteAddr());
    }

    @PostMapping("/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reset(@RequestBody ResetRequest body) {
        auth.resetPassword(body.token(), body.newPassword());
    }

    @PostMapping("/verify-email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void verify(@RequestBody TokenRequest body) {
        auth.verifyEmail(body.token());
    }

    @PostMapping("/resend-verification")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void resend(@AuthenticationPrincipal AuthUser user) {
        auth.resendVerification(user);
    }

    private static UserDto dto(Session s) {
        return new UserDto(s.user().id().toString(), s.user().email(), s.user().verified());
    }

    private static String cookie(HttpServletRequest req, String name) {
        if (req.getCookies() == null) return null;
        return Arrays.stream(req.getCookies()).filter(c -> c.getName().equals(name)).map(Cookie::getValue).findFirst().orElse(null);
    }

    /** RN019: HttpOnly, Secure (configurável só para desenvolvimento em http) e SameSite=Lax. */
    private void setCookies(HttpServletResponse res, Session s) {
        res.addHeader(HttpHeaders.SET_COOKIE, build(ACCESS_COOKIE, s.accessToken(), "/", props.accessTtl()).toString());
        res.addHeader(HttpHeaders.SET_COOKIE, build(REFRESH_COOKIE, s.refreshToken(), REFRESH_PATH, props.refreshTtl()).toString());
    }

    private void clearCookies(HttpServletResponse res) {
        res.addHeader(HttpHeaders.SET_COOKIE, build(ACCESS_COOKIE, "", "/", Duration.ZERO).toString());
        res.addHeader(HttpHeaders.SET_COOKIE, build(REFRESH_COOKIE, "", REFRESH_PATH, Duration.ZERO).toString());
    }

    private ResponseCookie build(String name, String value, String path, Duration maxAge) {
        return ResponseCookie.from(name, value).httpOnly(true).secure(props.cookieSecure()).sameSite("Lax")
                .path(path).maxAge(maxAge).build();
    }

    /** Usado pelo endpoint de exclusão de conta. */
    public void expireCookies(HttpServletResponse res) {
        clearCookies(res);
    }
}
