package app.contador.user;

import app.contador.auth.AuthController;
import app.contador.auth.AuthUser;
import app.contador.auth.UserRepository;
import app.contador.common.ApiException;
import app.contador.counter.CounterDtos.AuditDto;
import app.contador.counter.CounterDtos.CounterDto;
import app.contador.counter.CounterDtos.EventDto;
import app.contador.counter.CounterService;
import app.contador.i18n.Messages;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users/me")
public class UserController {
    public record MeDto(String id, String email, boolean emailVerified, Instant createdAt,
                    boolean genericPushText, boolean holidaysEnabled, List<String> holidaysDismissed, String language) {}

    public record ExportedCounter(CounterDto counter, List<EventDto> events, List<AuditDto> audit) {}

    public record ExportedReminder(String counterId, String kind, Integer value, String timeOfDay, boolean enabled) {}

    public record ExportDto(MeDto user, List<ExportedCounter> counters, List<ExportedReminder> reminderRules) {}

    private final UserRepository users;
    private final CounterService counters;
    private final AuthController authController;
    private final java.time.Clock clock;
    private final app.contador.reminder.ReminderRepository reminders;

    public UserController(UserRepository users, CounterService counters, AuthController authController,
                          java.time.Clock clock, app.contador.reminder.ReminderRepository reminders) {
        this.reminders = reminders;
        this.clock = clock;
        this.users = users;
        this.counters = counters;
        this.authController = authController;
    }

    @GetMapping
    MeDto me(@AuthenticationPrincipal AuthUser user) {
        return meDto(user);
    }

    /** Preferência de texto genérico nas notificações push. Exige booleano JSON estrito. */
    @PatchMapping
    MeDto update(@AuthenticationPrincipal AuthUser user, @RequestBody com.fasterxml.jackson.databind.JsonNode body) {
        if (body == null || !body.isObject()) throw ApiException.validation("BODY_INVALID");
        if (!body.has("genericPushText") && !body.has("holidaysEnabled") && !body.has("holidaysDismissed")
                && !body.has("language"))
            throw ApiException.validation("BODY_INVALID");
        var gen = body.get("genericPushText");
        var en = body.get("holidaysEnabled");
        var dis = body.get("holidaysDismissed");
        if (body.has("genericPushText") && (gen == null || !gen.isBoolean())) throw ApiException.validation("GENERIC_PUSH_TEXT_INVALID");
        if (body.has("holidaysEnabled") && (en == null || !en.isBoolean())) throw ApiException.validation("HOLIDAYS_ENABLED_INVALID");
        var lang = body.get("language");
        if (body.has("language") && (lang == null || !lang.isTextual() || !Messages.isSupported(lang.textValue())))
            throw ApiException.validation("INVALID_LANGUAGE");
        List<String> keys = null;
        if (body.has("holidaysDismissed")) {
            if (dis == null || !dis.isArray() || dis.size() > 20) throw ApiException.validation("HOLIDAYS_DISMISSED_INVALID");
            keys = new java.util.ArrayList<>();
            for (var n : dis) {
                if (!n.isTextual() || !CounterService.validHolidayKey(n.textValue())) throw ApiException.validation("HOLIDAYS_DISMISSED_INVALID");
                if (!keys.contains(n.textValue())) keys.add(n.textValue());
            }
        }
        var now = clock.instant();
        if (lang != null) users.updateLanguage(user.id(), lang.textValue(), now);
        if (gen != null) users.updateGenericPushText(user.id(), gen.booleanValue(), now);
        if (en != null || keys != null) {
            String json;
            try { json = keys == null ? null : new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(keys); }
            catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new IllegalStateException(e); }
            users.updateHolidays(user.id(), en == null ? null : en.booleanValue(), json, now);
        }
        return meDto(user);
    }

    /** LGPD: portabilidade. Só dados do próprio usuário. */
    @GetMapping("/export")
    ExportDto export(@AuthenticationPrincipal AuthUser user) {
        var all = counters.list(user).stream()
                .map(c -> new ExportedCounter(c, counters.events(user, c.id()), counters.audit(user, c.id())))
                .toList();
        var rules = reminders.listByUser(user.id()).stream()
                .map(r -> new ExportedReminder(r.counterId().toString(), r.kind(), r.value(),
                        r.timeOfDay().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")), r.enabled()))
                .toList();
        return new ExportDto(meDto(user), all, rules);
    }

    /**
     * RN016: apaga a conta e tudo que depende dela (cascata no banco, em uma transação),
     * invalida as sessões e limpa os cookies. Os dados locais do navegador não são tocados.
     */
    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal AuthUser user, HttpServletResponse res) {
        users.delete(user.id());
        authController.expireCookies(res);
    }

    private static List<String> parseKeys(String json) {
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().readValue(json,
                    new com.fasterxml.jackson.core.type.TypeReference<List<String>>() {});
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) { return List.of(); }
    }

    private MeDto meDto(AuthUser user) {
        var row = users.findById(user.id()).orElseThrow(ApiException::notFound);
        return new MeDto(row.id().toString(), row.email(), row.verified(), row.createdAt(), row.genericPushText(),
                row.holidaysEnabled(), parseKeys(row.holidaysDismissed()), row.language());
    }
}
