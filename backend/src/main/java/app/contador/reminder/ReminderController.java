package app.contador.reminder;

import app.contador.auth.AuthUser;
import app.contador.common.ApiException;
import app.contador.common.RateLimiter;
import app.contador.push.PushProperties;
import app.contador.counter.CounterRepository;
import app.contador.counter.CounterType;
import java.time.Clock;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** CRUD de regras de lembrete (RN028). Contador alheio ou inexistente = 404. */
@RestController
@RequestMapping("/api/v1/counters/{counterId}/reminders")
public class ReminderController {
    public static final int MAX_RULES = 5;
    private static final LocalTime DEFAULT_TIME = LocalTime.of(9, 0);
    private static final DateTimeFormatter HHMM = DateTimeFormatter.ofPattern("HH:mm");

    /** timeOfDay no formato HH:mm; ausente = 09:00 na criação. */
    public record CreateRequest(String kind, Integer value, String timeOfDay, Boolean enabled) {}

    public record UpdateRequest(String kind, Integer value, String timeOfDay, Boolean enabled) {}

    public record RuleDto(String id, String kind, Integer value, String timeOfDay, boolean enabled) {}

    private final CounterRepository counters;
    private final ReminderRepository rules;
    private final Clock clock;
    private final RateLimiter limiter;
    private final PushProperties props;

    public ReminderController(CounterRepository counters, ReminderRepository rules, Clock clock, RateLimiter limiter,
                              PushProperties props) {
        this.limiter = limiter;
        this.props = props;
        this.counters = counters;
        this.rules = rules;
        this.clock = clock;
    }

    private CounterRepository.CounterRow counter(AuthUser user, UUID counterId) {
        limiter.check("reminders:" + user.id(), props.reminderRequestsPerMinute(), java.time.Duration.ofMinutes(1));
        return counters.find(counterId, user.requireVerified().id()).orElseThrow(ApiException::notFound);
    }

    @GetMapping
    List<RuleDto> list(@AuthenticationPrincipal AuthUser user, @PathVariable UUID counterId) {
        counter(user, counterId);
        return rules.list(counterId).stream().map(ReminderController::dto).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    RuleDto create(@AuthenticationPrincipal AuthUser user, @PathVariable UUID counterId, @RequestBody CreateRequest body) {
        var c = counter(user, counterId);
        String kind = body.kind();
        Integer value = body.value();
        LocalTime time = body.timeOfDay() == null ? DEFAULT_TIME : parseTime(body.timeOfDay());
        validate(c.type(), kind, value);
        rules.lockCounter(counterId);
        if (rules.count(counterId) >= MAX_RULES) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "REMINDER_LIMIT");
        }
        UUID id = UUID.randomUUID();
        rules.insert(id, counterId, kind, value, time, body.enabled() == null || body.enabled(), clock.instant());
        return dto(rules.find(id, counterId).orElseThrow());
    }

    @PatchMapping("/{ruleId}")
    @Transactional
    RuleDto update(@AuthenticationPrincipal AuthUser user, @PathVariable UUID counterId, @PathVariable UUID ruleId,
                   @RequestBody UpdateRequest body) {
        var c = counter(user, counterId);
        var current = rules.find(ruleId, counterId).orElseThrow(ApiException::notFound);
        String kind = body.kind() != null ? body.kind() : current.kind();
        Integer value = body.value() != null ? body.value() : ("ON_TARGET".equals(kind) ? null : current.value());
        LocalTime time = body.timeOfDay() != null ? parseTime(body.timeOfDay()) : current.timeOfDay();
        boolean enabled = body.enabled() != null ? body.enabled() : current.enabled();
        validate(c.type(), kind, value);
        rules.update(ruleId, kind, value, time, enabled);
        return dto(rules.find(ruleId, counterId).orElseThrow());
    }

    @DeleteMapping("/{ruleId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal AuthUser user, @PathVariable UUID counterId, @PathVariable UUID ruleId) {
        counter(user, counterId);
        if (!rules.delete(ruleId, counterId)) throw ApiException.notFound();
    }

    private static final Set<String> TARGET_KINDS = Set.of("DAYS_BEFORE", "ON_TARGET", "FINAL_COUNTDOWN");
    private static final Set<String> OPEN_KINDS = Set.of("MILESTONE", "ANNIVERSARY");

    private static void validate(CounterType type, String kind, Integer value) {
        if (kind == null) throw ApiException.validation("KIND_INVALID");
        boolean ok = type == CounterType.TARGET ? TARGET_KINDS.contains(kind) : OPEN_KINDS.contains(kind);
        if (!ok) throw ApiException.validation("KIND_INVALID");
        if ("ON_TARGET".equals(kind)) {
            if (value != null) throw ApiException.validation("VALUE_INVALID");
        } else {
            int max = "ANNIVERSARY".equals(kind) ? 120 : 36500;
            if (value == null || value < 1 || value > max) throw ApiException.validation("VALUE_INVALID");
        }
    }

    private static LocalTime parseTime(String s) {
        try {
            if (!s.matches("\\d{2}:\\d{2}")) throw new DateTimeParseException("x", s, 0);
            return LocalTime.parse(s, HHMM);
        } catch (DateTimeParseException e) {
            throw ApiException.validation("TIME_INVALID");
        }
    }

    private static RuleDto dto(ReminderRepository.RuleRow r) {
        return new RuleDto(r.id().toString(), r.kind(), r.value(), r.timeOfDay().format(HHMM), r.enabled());
    }
}
