package app.contador.push;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * app.push.*: mode = webpush (padrão), log (só desenvolvimento) ou capture (testes).
 * As chaves VAPID vêm do ambiente (APP_PUSH_VAPID_PUBLIC_KEY / APP_PUSH_VAPID_PRIVATE_KEY), nunca do código.
 */
@ConfigurationProperties("app.push")
public record PushProperties(
        String mode,
        String vapidPublicKey,
        String vapidPrivateKey,
        String vapidSubject,
        boolean schedulerEnabled,
        Duration schedulerInterval,
        List<String> allowedEndpointHosts,
        Integer maxSubscriptionsPerUser,
        Integer pushRequestsPerMinute,
        Integer reminderRequestsPerMinute) {

    public static final List<String> DEFAULT_HOSTS = List.of("fcm.googleapis.com", "push.apple.com",
            "updates.push.services.mozilla.com", "notify.windows.com");

    public PushProperties {
        allowedEndpointHosts = allowedEndpointHosts == null || allowedEndpointHosts.isEmpty()
                ? DEFAULT_HOSTS : allowedEndpointHosts.stream().map(h -> h.trim().toLowerCase(java.util.Locale.ROOT))
                        .filter(h -> !h.isEmpty()).toList();
        maxSubscriptionsPerUser = maxSubscriptionsPerUser == null ? 10 : maxSubscriptionsPerUser;
        pushRequestsPerMinute = pushRequestsPerMinute == null ? 30 : pushRequestsPerMinute;
        reminderRequestsPerMinute = reminderRequestsPerMinute == null ? 60 : reminderRequestsPerMinute;
    }

    public boolean vapidConfigured() {
        return vapidPublicKey != null && !vapidPublicKey.isBlank() && vapidPrivateKey != null && !vapidPrivateKey.isBlank();
    }
}
