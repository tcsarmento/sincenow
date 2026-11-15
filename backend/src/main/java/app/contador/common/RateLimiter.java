package app.contador.common;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Janela fixa em memória (uma instância do backend no MVP). */
@Component
public class RateLimiter {
    private record Window(Instant start, int count) {}

    private final Clock clock;
    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    public RateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Conta uma tentativa e lança 429 quando passa de `limit` dentro de `window`. */
    public void check(String key, int limit, Duration window) {
        Instant now = clock.instant();
        Window w = windows.compute(key, (k, old) ->
                old == null || !now.isBefore(old.start().plus(window))
                        ? new Window(now, 1)
                        : new Window(old.start(), old.count() + 1));
        if (w.count() > limit) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED");
        }
        if (windows.size() > 10_000) {
            windows.values().removeIf(v -> now.isAfter(v.start().plus(Duration.ofHours(2))));
        }
    }

    public void clear(String key) {
        windows.remove(key);
    }

    public void reset() {
        windows.clear();
    }
}
