package app.contador.counter;

import app.contador.auth.AuthUser;
import app.contador.common.ApiException;
import app.contador.counter.CounterDtos.*;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Todas as rotas exigem e-mail verificado (RN022) e só enxergam contadores do próprio usuário (RN024). */
@RestController
@RequestMapping("/api/v1/counters")
public class CounterController {
    private final CounterService service;

    public CounterController(CounterService service) {
        this.service = service;
    }

    @GetMapping
    List<CounterDto> list(@AuthenticationPrincipal AuthUser user) {
        return service.list(user.requireVerified());
    }

    @PostMapping
    ResponseEntity<CounterDto> create(@AuthenticationPrincipal AuthUser user, @RequestBody CreateRequest body) {
        var result = service.create(user.requireVerified(), body);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.counter());
    }

    @GetMapping("/{id}")
    CounterDto get(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id) {
        return service.get(user.requireVerified(), id);
    }

    @PatchMapping("/{id}")
    CounterDto update(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id, @RequestBody UpdateRequest body) {
        return service.update(user.requireVerified(), id, body);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id) {
        service.delete(user.requireVerified(), id);
    }

    @PatchMapping("/{id}/start-date")
    StartDateResponse startDate(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id,
                                @RequestBody StartDateRequest body) {
        var out = service.changeStartDate(user.requireVerified(), id, body.startDate(), body.expectedVersion(), "ONLINE", null);
        return switch (out.status()) {
            case OK -> new StartDateResponse(id, out.counter().startDate(), out.counter().currentDays(), out.counter().version());
            case CONFLICT -> throw new ApiException(HttpStatus.CONFLICT, "VERSION_CONFLICT", out.codes(), out.counter());
            case NOT_FOUND -> throw ApiException.notFound();
            case INVALID -> throw ApiException.validation(out.codes());
        };
    }

    @PostMapping("/{id}/reset")
    ResponseEntity<ResetResponse> reset(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id,
                                        @RequestHeader("Idempotency-Key") String idempotencyKey) {
        return ResponseEntity.ok(service.reset(user.requireVerified(), id, idempotencyKey));
    }

    @GetMapping("/{id}/events")
    List<EventDto> events(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id) {
        return service.events(user.requireVerified(), id);
    }

    @GetMapping("/{id}/audit")
    List<AuditDto> audit(@AuthenticationPrincipal AuthUser user, @PathVariable UUID id) {
        return service.audit(user.requireVerified(), id);
    }
}
