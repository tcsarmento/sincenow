package app.contador.push;

import app.contador.auth.AuthUser;
import app.contador.common.ApiException;
import app.contador.common.RateLimiter;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Dispositivos de push (RN028). Só autenticado e com e-mail verificado; visitante não chega aqui. */
@RestController
@RequestMapping("/api/v1/push")
public class PushController {
    public record Keys(String p256dh, String auth) {}

    public record SubscribeRequest(String endpoint, Keys keys) {}

    public record SubscriptionDto(String id, String userAgent, Instant createdAt, Instant lastSeenAt) {}

    public record VapidKeyDto(String publicKey) {}

    private final PushSubscriptionRepository repo;
    private final PushProperties props;
    private final Clock clock;
    private final RateLimiter limiter;

    public PushController(PushSubscriptionRepository repo, PushProperties props, Clock clock, RateLimiter limiter) {
        this.limiter = limiter;
        this.repo = repo;
        this.props = props;
        this.clock = clock;
    }

    @GetMapping("/vapid-public-key")
    VapidKeyDto vapidKey(@AuthenticationPrincipal AuthUser user) {
        limit(user);
        user.requireVerified();
        if (props.vapidPublicKey() == null || props.vapidPublicKey().isBlank()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "PUSH_NOT_CONFIGURED");
        }
        return new VapidKeyDto(props.vapidPublicKey());
    }

    @PostMapping("/subscriptions")
    @ResponseStatus(HttpStatus.CREATED)
    SubscriptionDto subscribe(@AuthenticationPrincipal AuthUser user, @RequestBody SubscribeRequest body,
                              @RequestHeader(value = "User-Agent", required = false) String userAgent) {
        user.requireVerified();
        limit(user);
        if (body == null || body.keys() == null) throw ApiException.validation("SUBSCRIPTION_INVALID");
        String endpoint = body.endpoint();
        validateEndpoint(endpoint);
        validateKey(body.keys().p256dh());
        validateKey(body.keys().auth());
        String ua = userAgent == null ? null : userAgent.substring(0, Math.min(200, userAgent.length()));
        UUID id = repo.upsert(user.id(), endpoint, body.keys().p256dh(), body.keys().auth(), ua, clock.instant());
        repo.trim(user.id(), props.maxSubscriptionsPerUser(), id);
        return repo.list(user.id()).stream().filter(r -> r.id().equals(id)).findFirst().map(PushController::dto)
                .orElseThrow(ApiException::notFound);
    }

    @GetMapping("/subscriptions")
    List<SubscriptionDto> list(@AuthenticationPrincipal AuthUser user) {
        limit(user);
        return repo.list(user.requireVerified().id()).stream().map(PushController::dto).toList();
    }

    @DeleteMapping("/subscriptions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id) {
        limit(user);
        if (!repo.delete(id, user.requireVerified().id())) throw ApiException.notFound();
    }

    private static SubscriptionDto dto(PushSubscriptionRepository.Row r) {
        return new SubscriptionDto(r.id().toString(), r.userAgent(), r.createdAt(), r.lastSeenAt());
    }

    private void limit(AuthUser user) {
        limiter.check("push:" + user.id(), props.pushRequestsPerMinute(), Duration.ofMinutes(1));
    }

    /** O servidor faz requisições a este endpoint: HTTPS, porta 443, host na allowlist e nunca IP/host local (SSRF). */
    private void validateEndpoint(String endpoint) {
        if (endpoint == null || endpoint.length() > 2048) throw ApiException.validation("ENDPOINT_INVALID");
        try {
            URI uri = new URI(endpoint);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
            boolean ipLiteral = host.matches("[0-9.]+") || host.contains(":") || host.startsWith("[");
            boolean allowed = props.allowedEndpointHosts().stream()
                    .anyMatch(s -> host.equals(s) || host.endsWith("." + s));
            if (!"https".equals(uri.getScheme()) || host.isEmpty() || ipLiteral || host.equals("localhost")
                    || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")
                    || uri.getUserInfo() != null || !host.contains(".")
                    || (uri.getPort() != -1 && uri.getPort() != 443) || !allowed) {
                throw ApiException.validation("ENDPOINT_INVALID");
            }
        } catch (java.net.URISyntaxException e) {
            throw ApiException.validation("ENDPOINT_INVALID");
        }
    }

    private static void validateKey(String key) {
        if (key == null || key.isBlank() || key.length() > 255 || !key.matches("[A-Za-z0-9_\\-+/=]+")) {
            throw ApiException.validation("KEYS_INVALID");
        }
    }
}
