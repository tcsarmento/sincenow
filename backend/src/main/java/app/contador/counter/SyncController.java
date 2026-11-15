package app.contador.counter;

import app.contador.auth.AuthUser;
import app.contador.common.RateLimiter;
import app.contador.config.AppProperties;
import app.contador.counter.CounterDtos.SyncRequest;
import app.contador.counter.CounterDtos.SyncResponse;
import java.time.Duration;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sync")
public class SyncController {
    private final SyncService sync;
    private final RateLimiter limiter;
    private final AppProperties props;

    public SyncController(SyncService sync, RateLimiter limiter, AppProperties props) {
        this.sync = sync;
        this.limiter = limiter;
        this.props = props;
    }

    /** Eventos e mudanças de data feitos offline (RN014). Limite: 60 por minuto, 200 operações por lote. */
    @PostMapping("/events")
    SyncResponse events(@AuthenticationPrincipal AuthUser user, @RequestBody SyncRequest body) {
        user.requireVerified();
        limiter.check("sync:" + user.id(), props.limits().syncPerMinute(), Duration.ofMinutes(1));
        return sync.sync(user, body);
    }
}
