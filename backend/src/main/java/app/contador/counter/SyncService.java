package app.contador.counter;

import app.contador.auth.AuthUser;
import app.contador.common.ApiException;
import app.contador.config.AppProperties;
import app.contador.counter.CounterDtos.*;
import app.contador.counter.CounterRepository.CounterRow;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Importa operações feitas offline (RN014). Nenhuma falha de item derruba o lote:
 * cada operação volta com seu próprio status.
 */
@Service
public class SyncService {
    /** Tolerância para relógios de dispositivo um pouco adiantados. */
    static final Duration FUTURE_TOLERANCE = Duration.ofMinutes(5);

    private final CounterRepository repo;
    private final CounterService counters;
    private final AppProperties props;
    private final Clock clock;
    private final TransactionTemplate tx;

    public SyncService(CounterRepository repo, CounterService counters, AppProperties props, Clock clock,
                       TransactionTemplate tx) {
        this.repo = repo;
        this.counters = counters;
        this.props = props;
        this.clock = clock;
        this.tx = tx;
    }

    public SyncResponse sync(AuthUser user, SyncRequest req) {
        List<SyncEvent> events = req.events() == null ? List.of() : req.events();
        List<SyncStartDateChange> changes = req.startDateChanges() == null ? List.of() : req.startDateChanges();
        if (events.size() + changes.size() > props.limits().maxSyncOperations()) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "TOO_MANY_OPERATIONS");
        }
        // Mudanças de data primeiro: a validação dos eventos usa a data inicial já atualizada.
        List<SyncResult> changeResults = changes.stream().map(c -> applyChange(user, c)).toList();
        return new SyncResponse(applyEvents(user, events), changeResults);
    }

    private List<SyncResult> applyEvents(AuthUser user, List<SyncEvent> events) {
        return tx.execute(status -> processEvents(user, events));
    }

    private List<SyncResult> processEvents(AuthUser user, List<SyncEvent> events) {
        Instant now = clock.instant();
        // Processa em ordem cronológica, para dois resets offline em sequência não se rejeitarem.
        List<SyncEvent> ordered = new ArrayList<>(events);
        ordered.sort(Comparator.comparing(e -> e.clientEventAt() == null ? Instant.MAX : e.clientEventAt()));
        Map<SyncEvent, SyncResult> results = new HashMap<>();
        for (SyncEvent e : ordered) results.put(e, applyEvent(user, e, now));
        return events.stream().map(results::get).toList();
    }

    private SyncResult applyEvent(AuthUser user, SyncEvent e, Instant now) {
        String ref = e.eventId() == null ? null : e.eventId().toString();
        if (e.eventId() == null || e.counterId() == null || e.clientEventAt() == null) return rejected(ref, "INVALID_REQUEST");

        CounterRow c = repo.find(e.counterId(), user.id()).orElse(null);
        if (c == null) return rejected(ref, "COUNTER_NOT_FOUND");
        if (c.type() != CounterType.RESETTABLE) return rejected(ref, "RESET_NOT_ALLOWED");
        if (e.timezoneId() != null && !e.timezoneId().equals(c.timezoneId())) return rejected(ref, "TIMEZONE_MISMATCH");

        var existing = repo.findEvent(e.eventId());
        if (existing.isPresent()) {
            return existing.get().counterId().equals(c.id())
                    ? new SyncResult(ref, "DUPLICATE", List.of(), null)
                    : rejected(ref, "ID_TAKEN");
        }
        if (e.clientEventAt().isAfter(now.plus(FUTURE_TOLERANCE))) return rejected(ref, "FUTURE_EVENT");
        if (CounterCalculator.localDate(e.clientEventAt(), ZoneId.of(c.timezoneId())).isBefore(c.startDate())) {
            return rejected(ref, "BEFORE_START_DATE");
        }
        var last = repo.lastReset(c.id());
        if (last.isPresent() && !e.clientEventAt().isAfter(last.get())) return rejected(ref, "BEFORE_LAST_RESET");

        // Sem validação de horário pelo servidor: fica marcado como OFFLINE.
        repo.insertEvent(e.eventId(), c.id(), e.clientEventAt(), "OFFLINE", e.clientEventAt(), blank(e.description()), now);
        return new SyncResult(ref, "ACCEPTED", List.of(), null);
    }

    private SyncResult applyChange(AuthUser user, SyncStartDateChange c) {
        String ref = c.counterId() == null ? null : c.counterId().toString();
        if (c.counterId() == null) return rejected(ref, "INVALID_REQUEST");
        var out = counters.changeStartDate(user, c.counterId(), c.newStartDate(), c.expectedVersion(), "OFFLINE", c.clientChangedAt());
        return switch (out.status()) {
            case OK -> new SyncResult(ref, "ACCEPTED", List.of(), out.counter());
            case CONFLICT -> new SyncResult(ref, "CONFLICT", out.codes(), out.counter());
            case NOT_FOUND -> rejected(ref, "COUNTER_NOT_FOUND");
            case INVALID -> new SyncResult(ref, "REJECTED", out.codes(), null);
        };
    }

    private static SyncResult rejected(String ref, String reason) {
        return new SyncResult(ref, "REJECTED", List.of(reason), null);
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

}
