package app.contador.auth;

import app.contador.auth.TokenRepository.Kind;
import app.contador.auth.UserRepository.UserRow;
import app.contador.common.ApiException;
import app.contador.common.RateLimiter;
import app.contador.config.AppProperties;
import app.contador.i18n.Messages;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Duration HOUR = Duration.ofHours(1);

    public record Session(UserRow user, String accessToken, String refreshToken) {}

    private final UserRepository users;
    private final TokenRepository tokens;
    private final TokenService tokenService;
    private final PasswordEncoder encoder;
    private final MailSender mail;
    private final RateLimiter limiter;
    private final AppProperties props;
    private final Clock clock;
    /** Hash de uma senha qualquer, comparado quando o e-mail não existe, para o tempo de resposta não revelar a conta. */
    private final String dummyHash;

    public AuthService(UserRepository users, TokenRepository tokens, TokenService tokenService, PasswordEncoder encoder,
                       MailSender mail, RateLimiter limiter, AppProperties props, Clock clock) {
        this.users = users;
        this.tokens = tokens;
        this.tokenService = tokenService;
        this.encoder = encoder;
        this.mail = mail;
        this.limiter = limiter;
        this.props = props;
        this.clock = clock;
        this.dummyHash = encoder.encode("dummy-password-for-timing");
    }

    static String normalizeEmail(String email) {
        String e = email == null ? "" : email.trim().toLowerCase();
        if (e.length() > 255 || !EMAIL.matcher(e).matches()) throw ApiException.validation("INVALID_EMAIL");
        return e;
    }

    @Transactional
    public Session register(String rawEmail, String password, String rawLanguage, String ip) {
        limiter.check("register:ip:" + ip, props.limits().registerPerIp(), HOUR);
        String email = normalizeEmail(rawEmail);
        PasswordPolicy.validate(password, email);
        // RN030: ausente => en; inválido => 400
        String language = rawLanguage == null ? Messages.EN : rawLanguage;
        if (!Messages.isSupported(language)) throw ApiException.validation("INVALID_LANGUAGE");

        Instant now = clock.instant();
        UUID id = UUID.randomUUID();
        // RN021: o cadastro duplicado revela que o e-mail existe (troca consciente, mitigada pelo limite por IP).
        if (!users.insert(id, email, encoder.encode(password), language, now)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_TAKEN");
        }
        UserRow user = users.findById(id).orElseThrow();
        sendVerification(user);
        return issueSession(user);
    }

    public Session login(String rawEmail, String password, String ip) {
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase();
        limiter.check("login:ip:" + ip, props.limits().loginPerIp(), props.limits().loginWindow());
        limiter.check("login:email:" + email, props.limits().loginPerEmail(), props.limits().loginWindow());

        UserRow user = users.findByEmail(email).orElse(null);
        boolean ok = encoder.matches(password == null ? "" : password, user != null ? user.passwordHash() : dummyHash);
        if (user == null || !ok) throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");

        limiter.clear("login:email:" + email);
        return issueSession(user);
    }

    /** Rotaciona o refresh token. Reapresentar um token já usado indica roubo: revoga todos do usuário. */
    @Transactional(noRollbackFor = ApiException.class)
    public Session refresh(String refreshToken) {
        if (refreshToken == null) throw unauthorized();
        Instant now = clock.instant();
        var row = tokens.find(Kind.REFRESH, TokenService.hash(refreshToken)).orElseThrow(AuthService::unauthorized);
        if (row.consumedAt() != null) {
            tokens.consumeAllForUser(Kind.REFRESH, row.userId(), now);
            throw unauthorized();
        }
        if (!now.isBefore(row.expiresAt()) || !tokens.consume(Kind.REFRESH, row.id(), now)) throw unauthorized();
        UserRow user = users.findById(row.userId()).orElseThrow(AuthService::unauthorized);
        return issueSession(user);
    }

    public void logout(String refreshToken) {
        if (refreshToken == null) return;
        tokens.find(Kind.REFRESH, TokenService.hash(refreshToken))
                .ifPresent(row -> tokens.consume(Kind.REFRESH, row.id(), clock.instant()));
    }

    /** RN021: resposta sempre igual, exista a conta ou não. */
    @Transactional
    public void forgotPassword(String rawEmail, String ip) {
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase();
        limiter.check("forgot:ip:" + ip, props.limits().forgotPerHour(), HOUR);
        limiter.check("forgot:email:" + email, props.limits().forgotPerHour(), HOUR);

        users.findByEmail(email).ifPresent(user -> {
            Instant now = clock.instant();
            tokens.consumeAllForUser(Kind.PASSWORD_RESET, user.id(), now);
            String token = tokenService.newOpaqueToken();
            tokens.create(Kind.PASSWORD_RESET, user.id(), TokenService.hash(token), now.plus(props.resetTtl()), now);
            safeSend(() -> mail.sendPasswordReset(user.email(), props.appUrl() + "/reset-password?token=" + token, user.language()));
        });
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        Instant now = clock.instant();
        var row = validToken(Kind.PASSWORD_RESET, token, now);
        UserRow user = users.findById(row.userId()).orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN"));
        PasswordPolicy.validate(newPassword, user.email());
        if (!tokens.consume(Kind.PASSWORD_RESET, row.id(), now)) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN");
        users.updatePassword(user.id(), encoder.encode(newPassword), now);
        tokens.consumeAllForUser(Kind.REFRESH, user.id(), now);
    }

    @Transactional
    public void verifyEmail(String token) {
        Instant now = clock.instant();
        var row = validToken(Kind.EMAIL_VERIFICATION, token, now);
        if (!tokens.consume(Kind.EMAIL_VERIFICATION, row.id(), now)) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN");
        users.markVerified(row.userId(), now);
    }

    @Transactional
    public void resendVerification(AuthUser authUser) {
        limiter.check("resend:" + authUser.id(), props.limits().resendPerHour(), HOUR);
        users.findById(authUser.id()).filter(u -> !u.verified()).ifPresent(u -> {
            tokens.consumeAllForUser(Kind.EMAIL_VERIFICATION, u.id(), clock.instant());
            sendVerification(u);
        });
    }

    private TokenRepository.TokenRow validToken(Kind kind, String token, Instant now) {
        var invalid = new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN");
        if (token == null || token.isBlank()) throw invalid;
        var row = tokens.find(kind, TokenService.hash(token)).orElseThrow(() -> invalid);
        if (row.consumedAt() != null || !now.isBefore(row.expiresAt())) throw invalid;
        return row;
    }

    private void sendVerification(UserRow user) {
        Instant now = clock.instant();
        String token = tokenService.newOpaqueToken();
        tokens.create(Kind.EMAIL_VERIFICATION, user.id(), TokenService.hash(token), now.plus(props.verificationTtl()), now);
        safeSend(() -> mail.sendVerification(user.email(), props.appUrl() + "/verify-email?token=" + token, user.language()));
    }

    private Session issueSession(UserRow user) {
        Instant now = clock.instant();
        String refresh = tokenService.newOpaqueToken();
        tokens.create(Kind.REFRESH, user.id(), TokenService.hash(refresh), now.plus(props.refreshTtl()), now);
        return new Session(user, tokenService.issueAccessToken(user.id()), refresh);
    }

    /** Falha no envio não derruba a requisição; o usuário pode pedir novo envio. Sem e-mail no log (RN025). */
    private void safeSend(Runnable send) {
        try {
            send.run();
        } catch (RuntimeException e) {
            log.warn("Falha ao enviar e-mail transacional", e);
        }
    }

    private static ApiException unauthorized() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
    }
}
