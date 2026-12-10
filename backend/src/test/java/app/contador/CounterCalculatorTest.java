package app.contador;

import static org.assertj.core.api.Assertions.assertThat;

import app.contador.counter.CounterCalculator;
import app.contador.counter.CounterCalculator.Kind;
import app.contador.counter.CounterRepository.CounterRow;
import app.contador.counter.CounterType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Mesmos casos do motor do frontend (calc.test.ts). */
class CounterCalculatorTest {
    private static final Instant NOW = Instant.parse("2026-11-15T12:00:00Z");

    private static CounterRow counter(CounterType type, String start, String target, String tz) {
        return new CounterRow(UUID.randomUUID(), UUID.randomUUID(), "x", null, type, LocalDate.parse(start),
                target == null ? null : LocalDate.parse(target), tz, null, null, false, 0, NOW, NOW, "USER", null);
    }

    @Test
    void TST_001_002_alterar_data_inicial_recalcula() {
        assertThat(CounterCalculator.calculate(counter(CounterType.CONTINUOUS, "2025-01-01", null, "America/Sao_Paulo"), null, NOW).days()).isEqualTo(683);
        assertThat(CounterCalculator.calculate(counter(CounterType.CONTINUOUS, "2025-03-01", null, "America/Sao_Paulo"), null, NOW).days()).isEqualTo(624);
        assertThat(CounterCalculator.calculate(counter(CounterType.RESETTABLE, "2025-03-01", null, "America/Sao_Paulo"), null, NOW).days()).isEqualTo(624);
    }

    @Test
    void TST_003_contagem_desde_o_ultimo_reset_ignora_a_data_inicial() {
        Instant reset = Instant.parse("2026-11-01T15:00:00Z");
        assertThat(CounterCalculator.calculate(counter(CounterType.RESETTABLE, "2025-01-01", null, "America/Sao_Paulo"), reset, NOW).days()).isEqualTo(14);
        assertThat(CounterCalculator.calculate(counter(CounterType.RESETTABLE, "2020-06-01", null, "America/Sao_Paulo"), reset, NOW).days()).isEqualTo(14);
        assertThat(CounterCalculator.calculate(counter(CounterType.RESETTABLE, "2025-01-01", null, "America/Sao_Paulo"), NOW, NOW).days()).isZero();
    }

    @Test
    void TST_007_008_usa_o_fuso_do_contador() {
        Instant instant = Instant.parse("2026-11-15T02:00:00Z"); // 14/11 em SP, 15/11 em Auckland
        assertThat(CounterCalculator.calculate(counter(CounterType.CONTINUOUS, "2026-11-14", null, "America/Sao_Paulo"), null, instant).days()).isZero();
        assertThat(CounterCalculator.calculate(counter(CounterType.CONTINUOUS, "2026-11-14", null, "Pacific/Auckland"), null, instant).days()).isEqualTo(1);
    }

    @Test
    void TST_010_meta() {
        var remaining = CounterCalculator.calculate(counter(CounterType.TARGET, "2026-01-01", "2026-12-25", "America/Sao_Paulo"), null, NOW);
        assertThat(remaining.days()).isEqualTo(40);
        assertThat(remaining.kind()).isEqualTo(Kind.REMAINING);
        var after = CounterCalculator.calculate(counter(CounterType.TARGET, "2026-01-01", "2026-11-10", "America/Sao_Paulo"), null, NOW);
        assertThat(after.days()).isEqualTo(5);
        assertThat(after.kind()).isEqualTo(Kind.AFTER_TARGET);
        assertThat(CounterCalculator.calculate(counter(CounterType.TARGET, "2026-01-01", "2026-11-15", "America/Sao_Paulo"), null, NOW).days()).isZero();
    }
}
