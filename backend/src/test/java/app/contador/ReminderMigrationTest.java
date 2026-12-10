package app.contador;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.contador.support.IntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

class ReminderMigrationTest extends IntegrationTest {

    private UUID user() {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO users (id, email, password_hash) VALUES (:id, :e, 'x')")
                .param("id", id).param("e", newEmail()).update();
        return id;
    }

    private UUID counter(UUID userId) {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO counters (id, user_id, name, type, start_date, timezone_id) VALUES (:id, :u, 'c', 'CONTINUOUS', DATE '2026-01-01', 'UTC')")
                .param("id", id).param("u", userId).update();
        return id;
    }

    private UUID rule(UUID counterId) {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO reminder_rules (id, counter_id, kind) VALUES (:id, :c, 'ON_TARGET')")
                .param("id", id).param("c", counterId).update();
        return id;
    }

    private int count(String table, String col, UUID id) {
        return jdbc.sql("SELECT count(*) FROM " + table + " WHERE " + col + " = :id").param("id", id).query(Integer.class).single();
    }

    private void delivery(UUID ruleId, String date) {
        jdbc.sql("INSERT INTO reminder_deliveries (id, rule_id, due_date) VALUES (:id, :r, CAST(:d AS date))")
                .param("id", UUID.randomUUID()).param("r", ruleId).param("d", date).update();
    }

    private void subscription(UUID userId, String endpoint) {
        jdbc.sql("INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth) VALUES (:id, :u, :e, 'k', 'a')")
                .param("id", UUID.randomUUID()).param("u", userId).param("e", endpoint).update();
    }

    @Test
    void defaultsDasColunasETabelas() {
        UUID u = user();
        assertThat(jdbc.sql("SELECT generic_push_text FROM users WHERE id = :id").param("id", u).query(Boolean.class).single()).isFalse();
        UUID r = rule(counter(u));
        assertThat(jdbc.sql("SELECT to_char(time_of_day, 'HH24:MI') FROM reminder_rules WHERE id = :id").param("id", r).query(String.class).single()).isEqualTo("09:00");
        assertThat(jdbc.sql("SELECT enabled FROM reminder_rules WHERE id = :id").param("id", r).query(Boolean.class).single()).isTrue();
    }

    @Test
    void entregaEUnicaPorRegraEData() {
        UUID r = rule(counter(user()));
        delivery(r, "2026-05-01");
        assertThatThrownBy(() -> delivery(r, "2026-05-01")).isInstanceOf(DataIntegrityViolationException.class);
        delivery(r, "2026-05-02");
        assertThat(count("reminder_deliveries", "rule_id", r)).isEqualTo(2);
    }

    @Test
    void endpointDaAssinaturaEUnico() {
        UUID u = user();
        String ep = "https://fcm.googleapis.com/" + UUID.randomUUID();
        subscription(u, ep);
        assertThatThrownBy(() -> subscription(u, ep)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void kindInvalidoEhRejeitado() {
        UUID c = counter(user());
        assertThatThrownBy(() -> jdbc.sql("INSERT INTO reminder_rules (id, counter_id, kind) VALUES (:id, :c, 'NOPE')")
                .param("id", UUID.randomUUID()).param("c", c).update()).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void excluirContadorApagaRegrasEEntregas() {
        UUID u = user();
        UUID c = counter(u);
        UUID r = rule(c);
        delivery(r, "2026-05-01");
        jdbc.sql("DELETE FROM counters WHERE id = :id").param("id", c).update();
        assertThat(count("reminder_rules", "id", r)).isZero();
        assertThat(count("reminder_deliveries", "rule_id", r)).isZero();
        assertThat(count("users", "id", u)).isEqualTo(1);
    }

    @Test
    void excluirUsuarioApagaTudo() {
        UUID u = user();
        UUID c = counter(u);
        UUID r = rule(c);
        delivery(r, "2026-05-01");
        subscription(u, "https://fcm.googleapis.com/" + UUID.randomUUID());
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", u).update();
        assertThat(count("reminder_rules", "id", r)).isZero();
        assertThat(count("reminder_deliveries", "rule_id", r)).isZero();
        assertThat(count("push_subscriptions", "user_id", u)).isZero();
    }
}
