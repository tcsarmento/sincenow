package app.contador.counter;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

/**
 * RN028: datas de disparo devidas de uma regra de lembrete. Função pura; "agora" é parâmetro e
 * tudo é resolvido no fuso do contador (nunca no da JVM/dispositivo).
 */
public final class ReminderScheduleCalculator {
    /** Atraso máximo tolerado; depois disso o disparo é descartado. */
    public static final Duration MAX_DELAY = Duration.ofHours(24);

    private ReminderScheduleCalculator() {}

    public enum Kind { DAYS_BEFORE, ON_TARGET, FINAL_COUNTDOWN, MILESTONE, ANNIVERSARY }

    /** value: dias (DAYS_BEFORE, FINAL_COUNTDOWN, MILESTONE) ou intervalo em meses (ANNIVERSARY: 1 mensal, 12 anual). */
    public record Rule(Kind kind, Integer value, LocalTime timeOfDay) {}

    public record Due(LocalDate dueDate, ZonedDateTime fireAt) {}

    public static List<Due> due(CounterType type, LocalDate startDate, LocalDate targetDate, Instant lastReset,
                                String timezoneId, Rule rule, Set<LocalDate> alreadySent, Instant now) {
        ZoneId zone = ZoneId.of(timezoneId);
        LocalTime time = rule.timeOfDay() != null ? rule.timeOfDay() : LocalTime.of(9, 0);
        Instant earliest = now.minus(MAX_DELAY);

        List<Due> out = new ArrayList<>();
        for (LocalDate date : candidates(type, startDate, targetDate, lastReset, zone, rule, now)) {
            if (alreadySent.contains(date)) continue;
            ZonedDateTime fireAt = date.atTime(time).atZone(zone);
            Instant fire = fireAt.toInstant();
            if (fire.isAfter(now) || fire.isBefore(earliest)) continue;
            out.add(new Due(date, fireAt));
        }
        out.sort(Comparator.comparing(Due::dueDate));
        return out;
    }

    /** Datas candidatas na vizinhança de "hoje" (basta cobrir a janela de 24h). */
    private static List<LocalDate> candidates(CounterType type, LocalDate start, LocalDate target, Instant lastReset,
                                              ZoneId zone, Rule rule, Instant now) {
        Kind kind = rule.kind();
        Integer v = rule.value();
        LocalDate today = now.atZone(zone).toLocalDate();
        List<LocalDate> window = List.of(today.minusDays(2), today.minusDays(1), today, today.plusDays(1));

        if (type == CounterType.TARGET) {
            if (target == null) return List.of();
            List<LocalDate> dates = switch (kind) {
                case ON_TARGET -> List.of(target);
                case DAYS_BEFORE -> v != null && v > 0 ? List.of(target.minusDays(v)) : List.<LocalDate>of();
                case FINAL_COUNTDOWN -> {
                    if (v == null || v <= 0) yield List.<LocalDate>of();
                    List<LocalDate> l = new ArrayList<>();
                    for (int i = v - 1; i >= 0; i--) l.add(target.minusDays(i));
                    yield l;
                }
                default -> List.<LocalDate>of();
            };
            // meta atingida: nada depois do dia da meta
            return dates.stream().filter(d -> !d.isAfter(target)).toList();
        }

        LocalDate ref = type == CounterType.RESETTABLE && lastReset != null ? lastReset.atZone(zone).toLocalDate() : start;
        if (kind == Kind.MILESTONE) {
            return v != null && v > 0 ? List.of(ref.plusDays(v)) : List.of();
        }
        if (kind == Kind.ANNIVERSARY) {
            if (v == null || v <= 0) return List.of();
            List<LocalDate> l = new ArrayList<>();
            for (LocalDate d : window) {
                long months = (d.getYear() - ref.getYear()) * 12L + (d.getMonthValue() - ref.getMonthValue());
                for (long k = months - v; k <= months + v; k++) {
                    if (k <= 0 || k % v != 0) continue;
                    LocalDate a = ref.plusMonths(k);
                    if (a.equals(d) && !l.contains(a)) l.add(a);
                }
            }
            return l;
        }
        return List.of();
    }
}
