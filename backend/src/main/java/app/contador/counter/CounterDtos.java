package app.contador.counter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class CounterDtos {
    private CounterDtos() {}

    public record CreateRequest(UUID id, String name, String description, CounterType type, LocalDate startDate,
                                LocalDate targetDate, String timezoneId, String icon, String color, Boolean favorite,
                                String source, String holidayKey) {}

    /** Edição de campos comuns; tipo, fuso e data inicial não mudam por aqui. */
    public record UpdateRequest(Long expectedVersion, String name, String description, LocalDate targetDate,
                                String icon, String color, Boolean favorite) {}

    public record StartDateRequest(LocalDate startDate, Long expectedVersion) {}

    public record CounterDto(UUID id, String name, String description, CounterType type, LocalDate startDate,
                             LocalDate targetDate, String timezoneId, String icon, String color, boolean favorite,
                             long version, Instant createdAt, Instant updatedAt, long currentDays, String resultKind,
                             Instant lastResetAt, String source, String holidayKey) {}

    public record StartDateResponse(UUID id, LocalDate startDate, long currentDays, long version) {}

    public record ResetResponse(UUID counterId, String eventType, long currentDays) {}

    public record EventDto(UUID id, UUID counterId, String eventType, Instant eventDate, String origin,
                           Instant clientEventAt, String description) {}

    public record AuditDto(UUID id, String action, String oldValue, String newValue, Instant createdAt) {}

    // --- sincronização ---

    public record SyncEvent(UUID eventId, UUID counterId, Instant clientEventAt, String timezoneId, String description) {}

    public record SyncStartDateChange(UUID counterId, LocalDate newStartDate, Instant clientChangedAt, Long expectedVersion) {}

    public record SyncRequest(List<SyncEvent> events, List<SyncStartDateChange> startDateChanges) {}

    /** status: ACCEPTED, DUPLICATE, CONFLICT ou REJECTED. */
    public record SyncResult(String ref, String status, List<String> reasons, CounterDto current) {}

    public record SyncResponse(List<SyncResult> events, List<SyncResult> startDateChanges) {}
}
