package app.contador.reminder;

import static app.contador.common.Db.instant;

import app.contador.counter.CounterType;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ReminderRepository {
    public record RuleRow(UUID id, UUID counterId, String kind, Integer value, LocalTime timeOfDay, boolean enabled,
                          Instant createdAt) {}

    /** Regra ativa com os dados do contador e do dono necessários ao job. */
    public record ActiveRule(UUID ruleId, UUID counterId, UUID userId, String counterName, CounterType type,
                             LocalDate startDate, LocalDate targetDate, String timezoneId, String kind, Integer value,
                             LocalTime timeOfDay, boolean genericText, String language) {}

    private static final String COLS = "id, counter_id, kind, value, time_of_day, enabled, created_at";

    private final JdbcClient jdbc;

    public ReminderRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static RuleRow map(java.sql.ResultSet rs, int i) throws java.sql.SQLException {
        return new RuleRow(rs.getObject("id", UUID.class), rs.getObject("counter_id", UUID.class), rs.getString("kind"),
                (Integer) rs.getObject("value"), rs.getObject("time_of_day", LocalTime.class), rs.getBoolean("enabled"),
                instant(rs, "created_at"));
    }

    /** Serializa a criação de regras do mesmo contador (limite de 5). Chamar dentro de transação. */
    public void lockCounter(UUID counterId) {
        jdbc.sql("SELECT id FROM counters WHERE id = :id FOR UPDATE").param("id", counterId).query(UUID.class).optional();
    }

    public List<RuleRow> list(UUID counterId) {
        return jdbc.sql("SELECT " + COLS + " FROM reminder_rules WHERE counter_id = :c ORDER BY created_at, id")
                .param("c", counterId).query(ReminderRepository::map).list();
    }

    /** Regras de todos os contadores do usuário (exportação LGPD). */
    public List<RuleRow> listByUser(UUID userId) {
        return jdbc.sql("SELECT r.id, r.counter_id, r.kind, r.value, r.time_of_day, r.enabled, r.created_at "
                        + "FROM reminder_rules r JOIN counters c ON c.id = r.counter_id WHERE c.user_id = :u "
                        + "ORDER BY r.counter_id, r.created_at, r.id")
                .param("u", userId).query(ReminderRepository::map).list();
    }

    public Optional<RuleRow> find(UUID ruleId, UUID counterId) {
        return jdbc.sql("SELECT " + COLS + " FROM reminder_rules WHERE id = :id AND counter_id = :c")
                .param("id", ruleId).param("c", counterId).query(ReminderRepository::map).optional();
    }

    public int count(UUID counterId) {
        return jdbc.sql("SELECT count(*) FROM reminder_rules WHERE counter_id = :c").param("c", counterId)
                .query(Integer.class).single();
    }

    public void insert(UUID id, UUID counterId, String kind, Integer value, LocalTime time, boolean enabled, Instant now) {
        jdbc.sql("INSERT INTO reminder_rules (id, counter_id, kind, value, time_of_day, enabled, created_at) "
                        + "VALUES (:id, :c, :kind, :value, :time, :enabled, :now)")
                .param("id", id).param("c", counterId).param("kind", kind).param("value", value)
                .param("time", time).param("enabled", enabled).param("now", app.contador.common.Db.ts(now)).update();
    }

    public void update(UUID id, String kind, Integer value, LocalTime time, boolean enabled) {
        jdbc.sql("UPDATE reminder_rules SET kind = :kind, value = :value, time_of_day = :time, enabled = :enabled WHERE id = :id")
                .param("id", id).param("kind", kind).param("value", value).param("time", time)
                .param("enabled", enabled).update();
    }

    public boolean delete(UUID id, UUID counterId) {
        return jdbc.sql("DELETE FROM reminder_rules WHERE id = :id AND counter_id = :c")
                .param("id", id).param("c", counterId).update() == 1;
    }

    public List<ActiveRule> activeRules() {
        return jdbc.sql("""
                SELECT r.id AS rule_id, r.counter_id, c.user_id, c.name, c.type, c.start_date, c.target_date,
                       c.timezone_id, r.kind, r.value, r.time_of_day, u.generic_push_text, u.language
                FROM reminder_rules r
                JOIN counters c ON c.id = r.counter_id
                JOIN users u ON u.id = c.user_id
                WHERE r.enabled""")
                .query((rs, i) -> new ActiveRule(rs.getObject("rule_id", UUID.class), rs.getObject("counter_id", UUID.class),
                        rs.getObject("user_id", UUID.class), rs.getString("name"), CounterType.valueOf(rs.getString("type")),
                        rs.getObject("start_date", LocalDate.class), rs.getObject("target_date", LocalDate.class),
                        rs.getString("timezone_id"), rs.getString("kind"), (Integer) rs.getObject("value"),
                        rs.getObject("time_of_day", LocalTime.class), rs.getBoolean("generic_push_text"), rs.getString("language")))
                .list();
    }

    public Set<LocalDate> deliveredDates(UUID ruleId) {
        return new HashSet<>(jdbc.sql("SELECT due_date FROM reminder_deliveries WHERE rule_id = :r").param("r", ruleId)
                .query((rs, i) -> rs.getObject("due_date", LocalDate.class)).list());
    }

    /** Reserva (regra, data) antes de enviar: false se outra execução já reservou ou enviou. */
    public boolean claimDelivery(UUID ruleId, LocalDate dueDate, Instant now) {
        return jdbc.sql("INSERT INTO reminder_deliveries (id, rule_id, due_date, sent_at) VALUES (:id, :r, :d, :now) "
                        + "ON CONFLICT (rule_id, due_date) DO NOTHING")
                .param("id", UUID.randomUUID()).param("r", ruleId).param("d", dueDate)
                .param("now", app.contador.common.Db.ts(now)).update() == 1;
    }

    /** Libera a reserva quando nenhum dispositivo recebeu, para nova tentativa dentro da janela de 24h. */
    public void releaseDelivery(UUID ruleId, LocalDate dueDate) {
        jdbc.sql("DELETE FROM reminder_deliveries WHERE rule_id = :r AND due_date = :d")
                .param("r", ruleId).param("d", dueDate).update();
    }

    public void disableByCounter(UUID counterId) {
        jdbc.sql("UPDATE reminder_rules SET enabled = FALSE WHERE counter_id = :c").param("c", counterId).update();
    }
}
