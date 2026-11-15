package app.contador.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("app")
public record AppProperties(
        String jwtSecret,
        String allowedOrigin,
        String appUrl,
        boolean cookieSecure,
        Duration accessTtl,
        Duration refreshTtl,
        Duration verificationTtl,
        Duration resetTtl,
        String mailMode,
        String mailFrom,
        Limits limits) {

    public AppProperties {
        if (jwtSecret == null || jwtSecret.getBytes().length < 32) {
            throw new IllegalStateException("APP_JWT_SECRET (app.jwt-secret) precisa ter ao menos 32 caracteres");
        }
    }

    public record Limits(
            int loginPerEmail,
            int loginPerIp,
            Duration loginWindow,
            int registerPerIp,
            int forgotPerHour,
            int resendPerHour,
            int syncPerMinute,
            int maxBodyBytes,
            int maxSyncOperations) {}
}
