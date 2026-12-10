package app.contador;

import static org.assertj.core.api.Assertions.assertThat;

import app.contador.counter.CounterType;
import app.contador.counter.ReminderScheduleCalculator;
import app.contador.counter.ReminderScheduleCalculator.Due;
import app.contador.counter.ReminderScheduleCalculator.Kind;
import app.contador.counter.ReminderScheduleCalculator.Rule;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ReminderScheduleCalculatorTest {
    private static final String SP = "America/Sao_Paulo";
    private static final Set<LocalDate> NONE = Set.of();

    private static Rule rule(Kind k, Integer v) { return new Rule(k, v, LocalTime.of(9, 0)); }

    private static List<Due> calc(CounterType t, String start, String target, String reset, String tz, Rule r,
                                  Set<LocalDate> sent, String now) {
        return ReminderScheduleCalculator.due(t, LocalDate.parse(start), target == null ? null : LocalDate.parse(target),
                reset == null ? null : Instant.parse(reset), tz, r, sent, Instant.parse(now));
    }

    @Test
    void TST_050_faltando_7_dias() {
        // meta 2026-12-20 -> disparo 2026-12-13 09:00 SP = 12:00Z
        var r = rule(Kind.DAYS_BEFORE, 7);
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, NONE, "2026-12-13T11:59:00Z")).isEmpty();
        var due = calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, NONE, "2026-12-13T12:00:00Z");
        assertThat(due).hasSize(1);
        assertThat(due.get(0).dueDate()).isEqualTo(LocalDate.parse("2026-12-13"));
        assertThat(due.get(0).fireAt().toInstant()).isEqualTo(Instant.parse("2026-12-13T12:00:00Z"));
    }

    @Test
    void TST_051_fuso_do_contador_e_nao_do_dispositivo() {
        // 2026-12-13T02:00Z: ainda dia 12 em SP, ja dia 13 em Tokyo (11:00 local, apos 09:00)
        var r = rule(Kind.ON_TARGET, null);
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-13", null, SP, r, NONE, "2026-12-13T02:00:00Z")).isEmpty();
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-13", null, "Asia/Tokyo", r, NONE, "2026-12-13T02:00:00Z")).hasSize(1);
        // virada de dia: 2026-12-13T00:30Z = 21:30 do dia 12 em SP; marco cai em 12/12 em SP
        var m = rule(Kind.MILESTONE, 30);
        // start 2026-11-12 + 30 = 2026-12-12 09:00 SP = 12:00Z
        assertThat(calc(CounterType.CONTINUOUS, "2026-11-12", null, null, SP, m, NONE, "2026-12-12T12:00:00Z")).hasSize(1);
    }

    @Test
    void horario_de_verao_lacuna_e_sobreposicao() {
        // Santiago: DST inicia 2026-09-06 00:00 -> 01:00 (lacuna). Disparo 00:30 vira 01:30 local.
        var r = new Rule(Kind.ON_TARGET, null, LocalTime.of(0, 30));
        var due = calc(CounterType.TARGET, "2026-01-01", "2026-09-06", null, "America/Santiago", r, NONE, "2026-09-06T06:00:00Z");
        assertThat(due).hasSize(1);
        assertThat(due.get(0).fireAt().toLocalTime()).isEqualTo(LocalTime.of(1, 30));
        // Nova York, dia de fim do horario de verao (2026-11-01): 09:00 EST = 14:00Z
        var ny = calc(CounterType.TARGET, "2026-01-01", "2026-11-01", null, "America/New_York", rule(Kind.ON_TARGET, null), NONE, "2026-11-01T14:00:00Z");
        assertThat(ny).hasSize(1);
    }

    @Test
    void TST_052_marco_30_dias_continuous() {
        var m = rule(Kind.MILESTONE, 30);
        assertThat(calc(CounterType.CONTINUOUS, "2026-11-01", null, null, SP, m, NONE, "2026-12-01T12:00:00Z"))
                .extracting(Due::dueDate).containsExactly(LocalDate.parse("2026-12-01"));
        assertThat(calc(CounterType.CONTINUOUS, "2026-11-01", null, null, SP, m, NONE, "2026-11-30T12:00:00Z")).isEmpty();
    }

    @Test
    void TST_053_reset_recomeca_marcos() {
        var m = rule(Kind.MILESTONE, 30);
        // reset em 2026-11-20 15:00Z (12:00 SP) -> marco 2026-12-20; marco antigo (2026-12-01) nao dispara
        assertThat(calc(CounterType.RESETTABLE, "2026-11-01", null, "2026-11-20T15:00:00Z", SP, m, NONE, "2026-12-01T12:00:00Z")).isEmpty();
        assertThat(calc(CounterType.RESETTABLE, "2026-11-01", null, "2026-11-20T15:00:00Z", SP, m, NONE, "2026-12-20T12:00:00Z"))
                .extracting(Due::dueDate).containsExactly(LocalDate.parse("2026-12-20"));
        // reset no mesmo dia da data atual: marco 30 so daqui a 30 dias
        assertThat(calc(CounterType.RESETTABLE, "2026-11-01", null, "2026-12-01T10:00:00Z", SP, m, NONE, "2026-12-01T12:00:00Z")).isEmpty();
        // reset perto da meia-noite UTC conta no dia de SP: 2026-11-21T01:00Z = 20/11 22:00 SP
        assertThat(calc(CounterType.RESETTABLE, "2026-11-01", null, "2026-11-21T01:00:00Z", SP, m, NONE, "2026-12-20T12:00:00Z")).hasSize(1);
    }

    @Test
    void TST_054_recalculo_nao_reenvia_enviado() {
        var r = rule(Kind.DAYS_BEFORE, 7);
        Set<LocalDate> sent = Set.of(LocalDate.parse("2026-12-13"));
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, sent, "2026-12-13T12:00:00Z")).isEmpty();
        // targetDate alterada: nova data de disparo (12/14), ainda nao enviada
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-21", null, SP, r, sent, "2026-12-14T12:00:00Z")).hasSize(1);
        // startDate alterada muda marco; data antiga ja enviada nao reaparece
        var m = rule(Kind.MILESTONE, 30);
        assertThat(calc(CounterType.CONTINUOUS, "2026-11-01", null, null, SP, m, Set.of(LocalDate.parse("2026-12-01")), "2026-12-01T12:00:00Z")).isEmpty();
        assertThat(calc(CounterType.CONTINUOUS, "2026-11-02", null, null, SP, m, Set.of(LocalDate.parse("2026-12-01")), "2026-12-02T12:00:00Z")).hasSize(1);
    }

    @Test
    void TST_055_meta_atingida_envia_no_dia_e_desativa_depois() {
        var on = rule(Kind.ON_TARGET, null);
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, on, NONE, "2026-12-20T12:00:00Z")).hasSize(1);
        // dia seguinte, 08:00 SP (dentro de 24h do disparo): ainda entrega o "no dia da meta" pendente
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, on, NONE, "2026-12-21T11:00:00Z")).hasSize(1);
        // nunca dispara para datas apos a meta
        var fc = rule(Kind.FINAL_COUNTDOWN, 5);
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, fc, NONE, "2026-12-22T12:00:00Z")).isEmpty();
        // TARGET ignora marcos/aniversario
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, rule(Kind.MILESTONE, 7), NONE, "2026-01-08T12:00:00Z")).isEmpty();
    }

    @Test
    void contagem_final_todo_dia_nos_ultimos_n_dias() {
        var fc = rule(Kind.FINAL_COUNTDOWN, 3); // 18, 19, 20 (inclui o dia da meta)
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, fc, NONE, "2026-12-17T12:00:00Z")).isEmpty();
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, fc, NONE, "2026-12-18T12:00:00Z")).hasSize(1);
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, fc, Set.of(LocalDate.parse("2026-12-18")), "2026-12-19T12:00:00Z"))
                .extracting(Due::dueDate).containsExactly(LocalDate.parse("2026-12-19"));
    }

    @Test
    void TST_056_atraso_ate_24h_envia_uma_vez() {
        var r = rule(Kind.DAYS_BEFORE, 7);
        String now = "2026-12-14T11:59:00Z"; // 23h59 apos 12:00Z do dia 13
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, NONE, now)).hasSize(1);
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, Set.of(LocalDate.parse("2026-12-13")), now)).isEmpty();
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, NONE, "2026-12-14T12:00:00Z")).hasSize(1); // exatamente 24h
    }

    @Test
    void TST_057_atraso_maior_que_24h_descarta() {
        var r = rule(Kind.DAYS_BEFORE, 7);
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, NONE, "2026-12-14T12:00:01Z")).isEmpty();
    }

    @Test
    void TST_058_executar_duas_vezes_nao_duplica() {
        var r = rule(Kind.DAYS_BEFORE, 7);
        var first = calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, NONE, "2026-12-13T12:00:00Z");
        var sent = Set.of(first.get(0).dueDate());
        assertThat(calc(CounterType.TARGET, "2026-01-01", "2026-12-20", null, SP, r, sent, "2026-12-13T12:05:00Z")).isEmpty();
    }

    @Test
    void aniversario_mensal_e_anual() {
        var monthly = rule(Kind.ANNIVERSARY, 1);
        var yearly = rule(Kind.ANNIVERSARY, 12);
        assertThat(calc(CounterType.CONTINUOUS, "2025-10-15", null, null, SP, monthly, NONE, "2026-12-15T12:00:00Z")).hasSize(1);
        assertThat(calc(CounterType.CONTINUOUS, "2025-10-15", null, null, SP, yearly, NONE, "2026-12-15T12:00:00Z")).isEmpty();
        assertThat(calc(CounterType.CONTINUOUS, "2025-12-15", null, null, SP, yearly, NONE, "2026-12-15T12:00:00Z")).hasSize(1);
        // dia 31 em mes curto: ajusta para o ultimo dia (28/02/2026)
        assertThat(calc(CounterType.CONTINUOUS, "2025-12-31", null, null, SP, monthly, NONE, "2026-02-28T12:00:00Z")).hasSize(1);
        // o proprio dia inicial nao e aniversario
        assertThat(calc(CounterType.CONTINUOUS, "2026-12-15", null, null, SP, monthly, NONE, "2026-12-15T12:00:00Z")).isEmpty();
        // RESETTABLE: aniversario conta desde o ultimo reset
        assertThat(calc(CounterType.RESETTABLE, "2024-01-15", null, "2026-11-15T15:00:00Z", SP, monthly, NONE, "2026-12-15T12:00:00Z")).hasSize(1);
        assertThat(calc(CounterType.RESETTABLE, "2024-01-15", null, "2026-11-20T15:00:00Z", SP, monthly, NONE, "2026-12-15T12:00:00Z")).isEmpty();
    }

    @Test
    void valores_invalidos_nao_disparam() {
        assertThat(calc(CounterType.CONTINUOUS, "2026-11-01", null, null, SP, rule(Kind.MILESTONE, 0), NONE, "2026-11-01T12:00:00Z")).isEmpty();
        assertThat(calc(CounterType.CONTINUOUS, "2026-11-01", null, null, SP, rule(Kind.MILESTONE, null), NONE, "2026-11-01T12:00:00Z")).isEmpty();
        assertThat(calc(CounterType.TARGET, "2026-01-01", null, null, SP, rule(Kind.ON_TARGET, null), NONE, "2026-11-01T12:00:00Z")).isEmpty();
    }
}
