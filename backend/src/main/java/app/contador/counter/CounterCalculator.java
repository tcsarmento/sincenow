package app.contador.counter;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

/**
 * Mesmas regras do motor do frontend (domain/calc.ts): "hoje" é a data no fuso do contador.
 */
public final class CounterCalculator {
    private CounterCalculator() {}

    public enum Kind { ELAPSED, REMAINING, AFTER_TARGET }

    public record Result(long days, Kind kind) {}

    public static LocalDate localDate(Instant instant, ZoneId zone) {
        return instant.atZone(zone).toLocalDate();
    }

    public static Result calculate(CounterRepository.CounterRow c, Instant lastReset, Instant now) {
        ZoneId zone = ZoneId.of(c.timezoneId());
        LocalDate today = localDate(now, zone);

        if (c.type() == CounterType.TARGET) {
            LocalDate target = c.targetDate() != null ? c.targetDate() : c.startDate();
            long remaining = ChronoUnit.DAYS.between(today, target);
            return remaining > 0 ? new Result(remaining, Kind.REMAINING) : new Result(-remaining, Kind.AFTER_TARGET);
        }

        LocalDate reference = c.type() == CounterType.RESETTABLE && lastReset != null
                ? localDate(lastReset, zone)
                : c.startDate();
        return new Result(Math.max(0, ChronoUnit.DAYS.between(reference, today)), Kind.ELAPSED);
    }
}
