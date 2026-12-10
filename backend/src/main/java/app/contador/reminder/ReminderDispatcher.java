package app.contador.reminder;

import app.contador.counter.CounterRepository;
import app.contador.counter.ReminderScheduleCalculator;
import app.contador.counter.ReminderScheduleCalculator.Due;
import app.contador.counter.ReminderScheduleCalculator.Kind;
import app.contador.push.PushSender;
import app.contador.push.PushSubscriptionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * RN028: envia os lembretes devidos (com catch-up de até 24h, regra do calculador).
 * Idempotente por (regra, data): a reserva em reminder_deliveries precede o envio, então duas execuções
 * (ou duas instâncias) não duplicam. Se nenhum dispositivo recebe, a reserva é liberada para nova tentativa.
 * Logs só com contagens; nunca nome de contador, endpoint ou e-mail.
 */
@Component
public class ReminderDispatcher {
    private static final Logger log = LoggerFactory.getLogger(ReminderDispatcher.class);

    private record Item(ReminderRepository.ActiveRule rule, Due due, boolean claimed) {}

    private final ReminderRepository rules;
    private final CounterRepository counters;
    private final PushSubscriptionRepository subscriptions;
    private final PushSender sender;
    private final ObjectMapper mapper;
    private final Clock clock;

    public ReminderDispatcher(ReminderRepository rules, CounterRepository counters, PushSubscriptionRepository subscriptions,
                       PushSender sender, ObjectMapper mapper, Clock clock) {
        this.rules = rules;
        this.counters = counters;
        this.subscriptions = subscriptions;
        this.sender = sender;
        this.mapper = mapper;
        this.clock = clock;
    }

    /** Uma passada completa; devolve quantas notificações foram entregues a ao menos um dispositivo. */
    public int runOnce() {
        Instant now = clock.instant();
        // usuário + instante de disparo -> itens (mesmo horário vira uma só notificação)
        Map<String, List<Item>> groups = new LinkedHashMap<>();
        for (var r : rules.activeRules()) {
            Instant lastReset = counters.lastReset(r.counterId()).orElse(null);
            var rule = new ReminderScheduleCalculator.Rule(Kind.valueOf(r.kind()), r.value(), r.timeOfDay());
            List<Due> dues;
            try {
                dues = ReminderScheduleCalculator.due(r.type(), r.startDate(), r.targetDate(), lastReset, r.timezoneId(),
                        rule, rules.deliveredDates(r.ruleId()), now);
            } catch (RuntimeException e) {
                log.warn("Regra ignorada por dados inválidos ({})", e.getClass().getSimpleName());
                continue;
            }
            for (Due d : dues) {
                groups.computeIfAbsent(r.userId() + "|" + d.fireAt().toInstant(), k -> new ArrayList<>())
                        .add(new Item(r, d, false));
            }
        }
        int delivered = 0;
        // do disparo mais antigo para o mais recente
        var ordered = groups.values().stream()
                .sorted(java.util.Comparator.comparing(g -> g.get(0).due().fireAt().toInstant())).toList();
        for (var items : ordered) {
            try {
                if (deliver(items, now)) delivered++;
            } catch (RuntimeException e) {
                log.warn("Falha ao entregar um grupo de lembretes ({})", e.getClass().getSimpleName());
            }
        }
        return delivered;
    }

    private boolean deliver(List<Item> items, Instant now) {
        List<Item> claimed = items.stream().filter(i -> rules.claimDelivery(i.rule().ruleId(), i.due().dueDate(), now)).toList();
        if (claimed.isEmpty()) return false;

        UUID userId = claimed.get(0).rule().userId();
        var subs = subscriptions.list(userId);
        int ok = 0;
        if (!subs.isEmpty()) {
            String payload = payload(claimed);
            for (var s : subs) {
                var result = sender.send(new PushSender.Target(s.endpoint(), s.p256dh(), s.auth()), payload);
                if (result == PushSender.Result.OK) ok++;
                else if (result == PushSender.Result.GONE) subscriptions.deleteById(s.id());
            }
        }
        if (ok == 0) {
            claimed.forEach(i -> rules.releaseDelivery(i.rule().ruleId(), i.due().dueDate()));
            return false;
        }
        // Meta atingida: depois de avisar "no dia da meta", as regras do contador são desativadas.
        claimed.stream().filter(i -> Kind.ON_TARGET.name().equals(i.rule().kind()))
                .map(i -> i.rule().counterId()).distinct().forEach(rules::disableByCounter);
        return true;
    }

    private String payload(List<Item> items) {
        boolean generic = items.get(0).rule().genericText();
        Map<String, String> body = new LinkedHashMap<>();
        if (items.size() == 1) {
            var i = items.get(0);
            body.put("title", generic ? "Lembrete" : i.rule().counterName());
            body.put("body", generic ? "Você tem um lembrete." : text(i));
            body.put("url", "/counters/" + i.rule().counterId());
            body.put("tag", "reminder-" + i.rule().ruleId());
        } else {
            String names = items.stream().map(i -> i.rule().counterName()).distinct().reduce((a, b) -> a + ", " + b).orElse("");
            body.put("title", "Lembretes");
            body.put("body", generic ? "Você tem " + items.size() + " lembretes." : items.size() + " lembretes: " + names);
            body.put("url", "/");
            body.put("tag", "reminders-" + items.get(0).due().fireAt().toInstant().getEpochSecond());
        }
        try {
            return mapper.writeValueAsString(body);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String text(Item i) {
        var r = i.rule();
        int n = r.value() == null ? 0 : r.value();
        return switch (Kind.valueOf(r.kind())) {
            case ON_TARGET -> "Hoje é o dia da meta.";
            case DAYS_BEFORE -> days("Falta", "Faltam", n) + " para a meta.";
            case FINAL_COUNTDOWN -> {
                long left = java.time.temporal.ChronoUnit.DAYS.between(i.due().dueDate(), r.targetDate());
                yield left <= 0 ? "Hoje é o dia da meta." : days("Falta", "Faltam", (int) left) + " para a meta.";
            }
            case MILESTONE -> "Marco de " + n + (n == 1 ? " dia" : " dias") + " alcançado.";
            case ANNIVERSARY -> n == 1 ? "Aniversário mensal da contagem." : n == 12 ? "Aniversário anual da contagem."
                    : "Aniversário de " + n + " meses da contagem.";
        };
    }

    private static String days(String one, String many, int n) {
        return (n == 1 ? one : many) + " " + n + (n == 1 ? " dia" : " dias");
    }
}
