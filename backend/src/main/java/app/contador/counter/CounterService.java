package app.contador.counter;

import app.contador.auth.AuthUser;
import app.contador.common.ApiException;
import app.contador.counter.CounterDtos.*;
import app.contador.counter.CounterRepository.CounterRow;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class CounterService {
    static final int NAME_MAX = 120;
    static final int DESCRIPTION_MAX = 500;

    public record Created(CounterDto counter, boolean created) {}

    public enum Status { OK, CONFLICT, INVALID, NOT_FOUND }

    /** Resultado da troca de data inicial; não lança, para poder ser usado em lote sem marcar a transação como falha. */
    public record StartDateOutcome(Status status, CounterDto counter, List<String> codes) {}

    private final CounterRepository repo;
    private final Clock clock;
    private final ObjectMapper mapper;
    private final TransactionTemplate tx;

    public CounterService(CounterRepository repo, Clock clock, ObjectMapper mapper, TransactionTemplate tx) {
        this.repo = repo;
        this.clock = clock;
        this.mapper = mapper;
        this.tx = tx;
    }

    // ---------- consultas ----------

    public List<CounterDto> list(AuthUser user) {
        Instant now = clock.instant();
        return repo.list(user.id()).stream().map(c -> toDto(c, now)).toList();
    }

    public CounterDto get(AuthUser user, UUID id) {
        return toDto(find(user, id), clock.instant());
    }

    public List<EventDto> events(AuthUser user, UUID id) {
        find(user, id);
        return repo.events(id).stream().map(CounterService::toEventDto).toList();
    }

    public List<AuditDto> audit(AuthUser user, UUID id) {
        find(user, id);
        return repo.audit(id).stream()
                .map(a -> new AuditDto(a.id(), a.action(), a.oldValue(), a.newValue(), a.createdAt())).toList();
    }

    // ---------- escrita ----------

    /** Idempotente: o mesmo `id` do mesmo usuário devolve o contador existente. */
    @Transactional
    public Created create(AuthUser user, CreateRequest r) {
        Instant now = clock.instant();
        List<String> codes = new ArrayList<>();
        if (r.id() == null) codes.add("ID_REQUIRED");
        if (r.type() == null) codes.add("TYPE_REQUIRED");
        if (r.startDate() == null) codes.add("INVALID_START_DATE");
        validateText(r.name(), r.description(), r.icon(), r.color(), codes);

        ZoneId zone = zoneOrNull(r.timezoneId());
        if (zone == null) codes.add("INVALID_TIMEZONE");
        else if (r.type() != null && r.startDate() != null) codes.addAll(startDateCodes(r.type(), r.startDate(), zone, now));
        if (r.type() == CounterType.TARGET && r.targetDate() == null) codes.add("TARGET_REQUIRED");
        String source = r.source() == null ? "USER" : r.source();
        codes.addAll(holidayCodes(source, r.holidayKey(), r.type()));
        if (!codes.isEmpty()) throw ApiException.validation(codes);

        CounterRow row = new CounterRow(r.id(), user.id(), r.name().trim(), blankToNull(r.description()), r.type(),
                r.startDate(), r.type() == CounterType.TARGET ? r.targetDate() : null, r.timezoneId(),
                blankToNull(r.icon()), blankToNull(r.color()), Boolean.TRUE.equals(r.favorite()), 0, now, now, source, r.holidayKey());
        if (repo.insert(row)) return new Created(toDto(find(user, r.id()), now), true);

        // Mesmo id do usuário, ou mesmo holidayKey com outro id (outro dispositivo): devolve o existente, sem duplicar.
        CounterRow existing = repo.find(r.id(), user.id())
                .or(() -> r.holidayKey() == null ? java.util.Optional.empty() : repo.findByHolidayKey(user.id(), r.holidayKey()))
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "ID_TAKEN"));
        return new Created(toDto(existing, now), false);
    }

    @Transactional
    public CounterDto update(AuthUser user, UUID id, UpdateRequest r) {
        CounterRow c = find(user, id);
        String name = r.name() != null ? r.name() : c.name();
        String description = r.description() != null ? r.description() : c.description();
        LocalDate target = r.targetDate() != null ? r.targetDate() : c.targetDate();
        String icon = r.icon() != null ? r.icon() : c.icon();
        String color = r.color() != null ? r.color() : c.color();
        boolean favorite = r.favorite() != null ? r.favorite() : c.favorite();

        List<String> codes = new ArrayList<>();
        validateText(name, description, icon, color, codes);
        if (c.type() == CounterType.TARGET && target == null) codes.add("TARGET_REQUIRED");
        if (r.expectedVersion() == null) codes.add("EXPECTED_VERSION_REQUIRED");
        if (!codes.isEmpty()) throw ApiException.validation(codes);

        Instant now = clock.instant();
        int rows = repo.updateFields(id, user.id(), r.expectedVersion(), name.trim(), blankToNull(description),
                c.type() == CounterType.TARGET ? target : null, blankToNull(icon), blankToNull(color), favorite, now);
        if (rows == 0) throw conflict(c, now);
        return toDto(find(user, id), now);
    }

    /** RN013: troca a data inicial sem criar RESET nem mexer em eventos ou na data-alvo; registra auditoria. */
    public StartDateOutcome changeStartDate(AuthUser user, UUID id, LocalDate newStart, Long expectedVersion,
                                            String source, Instant clientChangedAt) {
        Instant now = clock.instant();
        CounterRow c = repo.find(id, user.id()).orElse(null);
        if (c == null) return new StartDateOutcome(Status.NOT_FOUND, null, List.of("NOT_FOUND"));

        List<String> codes = new ArrayList<>();
        if (newStart == null) codes.add("INVALID_START_DATE");
        else codes.addAll(startDateCodes(c.type(), newStart, ZoneId.of(c.timezoneId()), now));
        if (expectedVersion == null) codes.add("EXPECTED_VERSION_REQUIRED");
        if (!codes.isEmpty()) return new StartDateOutcome(Status.INVALID, null, codes);

        if (newStart.equals(c.startDate())) return new StartDateOutcome(Status.OK, toDto(c, now), List.of());
        if (!applyStartDate(c, newStart, expectedVersion, source, clientChangedAt, now)) {
            return new StartDateOutcome(Status.CONFLICT, toDto(repo.find(id, user.id()).orElse(c), now), List.of("VERSION_CONFLICT"));
        }
        return new StartDateOutcome(Status.OK, toDto(repo.find(id, user.id()).orElseThrow(), now), List.of());
    }

    /** Atualização e auditoria na mesma transação (TransactionTemplate: este método é chamado de dentro da classe). */
    private boolean applyStartDate(CounterRow c, LocalDate newStart, long expectedVersion, String source,
                                   Instant clientChangedAt, Instant now) {
        return Boolean.TRUE.equals(tx.execute(status -> {
            if (repo.updateStartDate(c.id(), c.userId(), expectedVersion, newStart, now) == 0) return false;
            Map<String, Object> newValue = new LinkedHashMap<>();
            newValue.put("startDate", newStart.toString());
            newValue.put("source", source);
            if (clientChangedAt != null) newValue.put("clientChangedAt", clientChangedAt.toString());
            repo.insertAudit(c.id(), "START_DATE_CHANGED", json(Map.of("startDate", c.startDate().toString())),
                    json(newValue), now);
            return true;
        }));
    }

    /** RN014: o instante é do servidor; `idempotencyKey` vira o id do evento e impede duplicação. */
    @Transactional
    public ResetResponse reset(AuthUser user, UUID id, String idempotencyKey) {
        UUID eventId = parseKey(idempotencyKey);
        CounterRow c = find(user, id);
        if (c.type() != CounterType.RESETTABLE) throw ApiException.validation("RESET_NOT_ALLOWED");

        Instant now = clock.instant();
        if (!repo.insertEvent(eventId, id, now, "SERVER", null, null, now)) {
            var existing = repo.findEvent(eventId).orElseThrow();
            if (!existing.counterId().equals(id)) throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED");
        }
        return new ResetResponse(id, "RESET", 0);
    }

    @Transactional
    public void delete(AuthUser user, UUID id) {
        if (!repo.delete(id, user.id())) throw ApiException.notFound();
    }

    // ---------- apoio ----------

    CounterRow find(AuthUser user, UUID id) {
        return repo.find(id, user.id()).orElseThrow(ApiException::notFound);
    }

    CounterDto toDto(CounterRow c, Instant now) {
        Instant last = repo.lastReset(c.id()).orElse(null);
        var r = CounterCalculator.calculate(c, last, now);
        return new CounterDto(c.id(), c.name(), c.description(), c.type(), c.startDate(), c.targetDate(), c.timezoneId(),
                c.icon(), c.color(), c.favorite(), c.version(), c.createdAt(), c.updatedAt(), r.days(), r.kind().name(), last,
                c.source(), c.holidayKey());
    }

    private static final java.util.regex.Pattern HOLIDAY_KEY =
            java.util.regex.Pattern.compile("^\\d{4}-\\d{2}-\\d{2}:[A-Za-z0-9_-]{1,29}$");

    /** RN029: HOLIDAY exige holidayKey YYYY-MM-DD:SLUG e type TARGET; USER não aceita holidayKey. */
    private static List<String> holidayCodes(String source, String key, CounterType type) {
        List<String> codes = new ArrayList<>();
        if (!source.equals("USER") && !source.equals("HOLIDAY")) { codes.add("INVALID_SOURCE"); return codes; }
        if (source.equals("USER")) {
            if (key != null) codes.add("HOLIDAY_KEY_NOT_ALLOWED");
            return codes;
        }
        if (key == null || !HOLIDAY_KEY.matcher(key).matches() || !validDate(key.substring(0, 10))) codes.add("INVALID_HOLIDAY_KEY");
        if (type != null && type != CounterType.TARGET) codes.add("HOLIDAY_REQUIRES_TARGET");
        return codes;
    }

    public static boolean validHolidayKey(String key) {
        return key != null && HOLIDAY_KEY.matcher(key).matches() && validDate(key.substring(0, 10));
    }

    private static boolean validDate(String s) {
        try { LocalDate.parse(s); return true; } catch (DateTimeException e) { return false; }
    }

    static EventDto toEventDto(CounterRepository.EventRow e) {
        return new EventDto(e.id(), e.counterId(), e.eventType(), e.eventDate(), e.origin(), e.clientEventAt(), e.description());
    }

    private ApiException conflict(CounterRow c, Instant now) {
        CounterRow current = repo.find(c.id(), c.userId()).orElse(c);
        return new ApiException(HttpStatus.CONFLICT, "VERSION_CONFLICT", List.of("VERSION_CONFLICT"), toDto(current, now));
    }

    /** RN013: data futura proibida fora de TARGET, avaliada no fuso do contador. */
    private List<String> startDateCodes(CounterType type, LocalDate start, ZoneId zone, Instant now) {
        if (type != CounterType.TARGET && start.isAfter(CounterCalculator.localDate(now, zone))) return List.of("START_DATE_FUTURE");
        return List.of();
    }

    private static void validateText(String name, String description, String icon, String color, List<String> codes) {
        if (name == null || name.isBlank()) codes.add("NAME_REQUIRED");
        else if (name.trim().length() > NAME_MAX) codes.add("NAME_TOO_LONG");
        if (description != null && description.length() > DESCRIPTION_MAX) codes.add("DESCRIPTION_TOO_LONG");
        if (icon != null && icon.length() > 40) codes.add("INVALID_ICON");
        if (color != null && color.length() > 20) codes.add("INVALID_COLOR");
    }

    /** Fuso IANA reconhecido; recusa deslocamentos como "+03:00", que não são regiões. */
    static ZoneId zoneOrNull(String id) {
        if (id == null || id.isBlank() || id.length() > 80 || !ZoneId.getAvailableZoneIds().contains(id)) return null;
        try {
            return ZoneId.of(id);
        } catch (DateTimeException e) {
            return null;
        }
    }

    private static UUID parseKey(String key) {
        try {
            return UUID.fromString(key == null ? "" : key.trim());
        } catch (IllegalArgumentException e) {
            throw ApiException.validation("INVALID_IDEMPOTENCY_KEY");
        }
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private String json(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
