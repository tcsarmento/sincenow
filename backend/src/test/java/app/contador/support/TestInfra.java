package app.contador.support;

import app.contador.auth.MailSender;
import app.contador.push.PushSender;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import javax.sql.DataSource;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** PostgreSQL embutido (um por JVM de teste), relógio controlável e e-mails capturados. */
@TestConfiguration(proxyBeanMethods = false)
public class TestInfra {
    private static final EmbeddedPostgres PG;

    static {
        try {
            PG = EmbeddedPostgres.start();
            Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                try { PG.close(); } catch (IOException ignored) { }
            }));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    public static final Instant DEFAULT_NOW = Instant.parse("2026-11-15T12:00:00Z");

    public static class MutableClock extends Clock {
        private volatile Instant now = DEFAULT_NOW;

        public void set(Instant instant) { this.now = instant; }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    public static class CapturingMailSender implements MailSender {
        public record Mail(String kind, String to, String link, String lang) {
            public String token() { return link.substring(link.indexOf("token=") + 6); }
        }

        private final List<Mail> sent = new CopyOnWriteArrayList<>();

        @Override public void sendVerification(String to, String link, String lang) { sent.add(new Mail("VERIFICATION", to, link, lang)); }
        @Override public void sendPasswordReset(String to, String link, String lang) { sent.add(new Mail("RESET", to, link, lang)); }

        public Mail last(String kind, String to) {
            List<Mail> matches = new ArrayList<>(sent.stream().filter(m -> m.kind().equals(kind) && m.to().equals(to)).toList());
            return matches.isEmpty() ? null : matches.get(matches.size() - 1);
        }

        public long count(String kind, String to) {
            return sent.stream().filter(m -> m.kind().equals(kind) && m.to().equals(to)).count();
        }
    }

    /** Captura os envios de push; o resultado por endpoint pode ser forçado (ex.: GONE). */
    public static class CapturingPushSender implements PushSender {
        public record Sent(Target target, String payload) {}

        public final List<Sent> sent = new CopyOnWriteArrayList<>();
        public final java.util.Map<String, Result> results = new java.util.concurrent.ConcurrentHashMap<>();

        @Override
        public Result send(Target target, String payloadJson) {
            sent.add(new Sent(target, payloadJson));
            return results.getOrDefault(target.endpoint(), Result.OK);
        }

        public void reset() { sent.clear(); results.clear(); }
    }

    @Bean
    CapturingPushSender pushSender() {
        return new CapturingPushSender();
    }

    @Bean
    DataSource dataSource() {
        return PG.getPostgresDatabase();
    }

    @Bean
    @Primary
    MutableClock testClock() {
        return new MutableClock();
    }

    @Bean
    CapturingMailSender mailSender() {
        return new CapturingMailSender();
    }
}
