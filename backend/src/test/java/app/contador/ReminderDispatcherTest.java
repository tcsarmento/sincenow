package app.contador;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.contador.push.PushSender;
import app.contador.reminder.ReminderDispatcher;
import app.contador.support.ApiClient;
import app.contador.support.IntegrationTest;
import app.contador.support.TestInfra;
import app.contador.support.TestInfra.CapturingPushSender;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Relógio fixo em 2026-11-15T12:00Z = 09:00 em America/Sao_Paulo (sem horário de verão em 2026),
 * horário padrão dos lembretes.
 */
class ReminderDispatcherTest extends IntegrationTest {
    private static final String SP = "America/Sao_Paulo";

    @Autowired CapturingPushSender push;
    @Autowired ReminderDispatcher job;

    @BeforeEach
    void clean() {
        push.reset();
        // o banco é compartilhado entre os testes e o job varre todas as regras
        jdbc.sql("DELETE FROM reminder_rules").update();
    }

    private UUID userId(String email) {
        return jdbc.sql("SELECT id FROM users WHERE email = :e").param("e", email).query(UUID.class).single();
    }

    private UUID counter(UUID user, String type, String start, String target, String name) {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO counters (id, user_id, name, type, start_date, target_date, timezone_id) "
                        + "VALUES (:id, :u, :n, :t, CAST(:s AS date), CAST(:g AS date), :tz)")
                .param("id", id).param("u", user).param("n", name).param("t", type).param("s", start)
                .param("g", target).param("tz", SP).update();
        return id;
    }

    private UUID rule(UUID counter, String kind, Integer value) {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO reminder_rules (id, counter_id, kind, value) VALUES (:id, :c, :k, :v)")
                .param("id", id).param("c", counter).param("k", kind).param("v", value).update();
        return id;
    }

    private String subscribe(ApiClient c) throws Exception {
        String endpoint = "https://fcm.googleapis.com/" + UUID.randomUUID();
        c.post("/api/v1/push/subscriptions", Map.of("endpoint", endpoint, "keys", Map.of("p256dh", "BPk-key_1", "auth", "auth_1")))
                .andExpect(status().isCreated());
        return endpoint;
    }

    private int deliveries() {
        return jdbc.sql("SELECT count(*) FROM reminder_deliveries").query(Integer.class).single();
    }

    private record Setup(ApiClient client, UUID user, UUID counter, UUID rule, String endpoint) {}

    /** Marco de 30 dias que cai em 2026-11-15 (início em 2026-10-16). */
    private Setup milestone() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        UUID user = userId(email);
        UUID counter = counter(user, "CONTINUOUS", "2026-10-16", null, "Sem fumar");
        UUID rule = rule(counter, "MILESTONE", 30);
        return new Setup(c, user, counter, rule, subscribe(c));
    }

    private JsonNode sentTo(String endpoint) throws Exception {
        var sent = push.sent.stream().filter(s -> s.target().endpoint().equals(endpoint)).toList();
        assertThat(sent).hasSize(1);
        return mapper.readTree(sent.get(0).payload());
    }

    @Test
    void envia_no_horario_no_fuso_do_contador() throws Exception {
        Setup s = milestone();
        clock.set(TestInfra.DEFAULT_NOW.minusSeconds(1)); // 08:59:59 em São Paulo
        assertThat(job.runOnce()).isZero();
        clock.set(TestInfra.DEFAULT_NOW);
        assertThat(job.runOnce()).isEqualTo(1);
        JsonNode p = sentTo(s.endpoint());
        assertThat(p.get("title").asText()).isEqualTo("Sem fumar");
        assertThat(p.get("body").asText()).contains("30 dias");
        assertThat(p.get("url").asText()).isEqualTo("/counters/" + s.counter());
    }

    @Test
    void catch_up_ate_24h_envia_uma_unica_vez_e_job_repetido_nao_duplica() throws Exception {
        Setup s = milestone();
        clock.set(TestInfra.DEFAULT_NOW.plus(Duration.ofHours(23)));
        assertThat(job.runOnce()).isEqualTo(1);
        assertThat(job.runOnce()).isZero();
        assertThat(job.runOnce()).isZero();
        assertThat(push.sent).hasSize(1);
        assertThat(deliveries()).isEqualTo(1);
    }

    @Test
    void execucoes_concorrentes_nao_duplicam() throws Exception {
        milestone();
        var pool = java.util.concurrent.Executors.newFixedThreadPool(4);
        try {
            var futures = java.util.stream.IntStream.range(0, 4).mapToObj(i -> pool.submit(() -> job.runOnce())).toList();
            for (var f : futures) f.get();
        } finally {
            pool.shutdown();
        }
        assertThat(push.sent).hasSize(1);
        assertThat(deliveries()).isEqualTo(1);
    }

    @Test
    void atraso_maior_que_24h_descarta() throws Exception {
        milestone();
        clock.set(TestInfra.DEFAULT_NOW.plus(Duration.ofHours(25)));
        assertThat(job.runOnce()).isZero();
        assertThat(push.sent).isEmpty();
        assertThat(deliveries()).isZero();
    }

    @Test
    void varios_lembretes_no_mesmo_horario_viram_uma_notificacao_que_abre_o_dashboard() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        UUID user = userId(email);
        UUID a = counter(user, "CONTINUOUS", "2026-10-16", null, "Alfa");
        UUID b = counter(user, "CONTINUOUS", "2026-10-15", null, "Beta");
        rule(a, "MILESTONE", 30);
        rule(b, "ANNIVERSARY", 1); // 2026-11-15 é o aniversário mensal de 2026-10-15
        String endpoint = subscribe(c);
        assertThat(job.runOnce()).isEqualTo(1);
        JsonNode p = sentTo(endpoint);
        assertThat(p.get("url").asText()).isEqualTo("/");
        assertThat(deliveries()).isEqualTo(2);
    }

    @Test
    void entrega_a_todos_os_dispositivos_e_remove_subscription_404_410() throws Exception {
        Setup s = milestone();
        String second = subscribe(s.client());
        String gone = subscribe(s.client());
        push.results.put(gone, PushSender.Result.GONE);
        assertThat(job.runOnce()).isEqualTo(1);
        assertThat(push.sent).hasSize(3);
        s.client().get("/api/v1/push/subscriptions").andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.length()").value(2));
        assertThat(jdbc.sql("SELECT count(*) FROM push_subscriptions WHERE endpoint = :e").param("e", gone).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM push_subscriptions WHERE endpoint = :e").param("e", second).query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void texto_generico_nao_leva_o_nome_do_contador() throws Exception {
        Setup s = milestone();
        jdbc.sql("UPDATE users SET generic_push_text = TRUE WHERE id = :u").param("u", s.user()).update();
        job.runOnce();
        String raw = push.sent.get(0).payload();
        assertThat(raw).doesNotContain("Sem fumar");
        assertThat(sentTo(s.endpoint()).get("url").asText()).isEqualTo("/counters/" + s.counter());
    }

    @Test
    void sem_dispositivo_nao_marca_enviado_e_tenta_de_novo_ao_registrar() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        UUID counter = counter(userId(email), "CONTINUOUS", "2026-10-16", null, "X");
        rule(counter, "MILESTONE", 30);
        assertThat(job.runOnce()).isZero();
        assertThat(deliveries()).isZero();
        subscribe(c);
        assertThat(job.runOnce()).isEqualTo(1);
    }

    @Test
    void falha_transitoria_libera_para_nova_tentativa() throws Exception {
        Setup s = milestone();
        push.results.put(s.endpoint(), PushSender.Result.FAILED);
        assertThat(job.runOnce()).isZero();
        assertThat(deliveries()).isZero();
        push.results.clear();
        assertThat(job.runOnce()).isEqualTo(1);
    }

    @Test
    void regra_desativada_ou_de_outro_usuario_nao_envia_a_quem_nao_e_dono() throws Exception {
        Setup s = milestone();
        jdbc.sql("UPDATE reminder_rules SET enabled = FALSE WHERE id = :id").param("id", s.rule()).update();
        assertThat(job.runOnce()).isZero();
        // outro usuário com dispositivo não recebe nada do contador alheio
        ApiClient other = verifiedUser();
        String otherEndpoint = subscribe(other);
        jdbc.sql("UPDATE reminder_rules SET enabled = TRUE WHERE id = :id").param("id", s.rule()).update();
        job.runOnce();
        assertThat(push.sent.stream().map(x -> x.target().endpoint())).containsExactly(s.endpoint()).doesNotContain(otherEndpoint);
    }

    @Test
    void meta_atingida_envia_no_dia_da_meta_e_desativa_as_regras_do_contador() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        UUID counter = counter(userId(email), "TARGET", "2026-01-01", "2026-11-15", "Viagem");
        rule(counter, "ON_TARGET", null);
        rule(counter, "FINAL_COUNTDOWN", 1); // só o dia da meta
        UUID other = counter(userId(email), "TARGET", "2026-01-01", "2026-12-25", "Natal");
        rule(other, "DAYS_BEFORE", 40);
        String endpoint = subscribe(c);
        assertThat(job.runOnce()).isEqualTo(1);
        JsonNode p = sentTo(endpoint); // ON_TARGET e FINAL_COUNTDOWN (último dia) e DAYS_BEFORE do outro: mesma hora
        assertThat(p.get("url").asText()).isEqualTo("/");
        assertThat(jdbc.sql("SELECT count(*) FROM reminder_rules WHERE counter_id = :c AND enabled").param("c", counter).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM reminder_rules WHERE counter_id = :c AND enabled").param("c", other).query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void lembrete_antes_da_meta_nao_desativa_as_regras() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        UUID counter = counter(userId(email), "TARGET", "2026-01-01", "2026-11-18", "Viagem");
        rule(counter, "DAYS_BEFORE", 3);
        rule(counter, "ON_TARGET", null);
        subscribe(c);
        assertThat(job.runOnce()).isEqualTo(1);
        assertThat(jdbc.sql("SELECT count(*) FROM reminder_rules WHERE counter_id = :c AND enabled").param("c", counter).query(Integer.class).single()).isEqualTo(2);
    }

    private long version(ApiClient c, UUID counter) throws Exception {
        return c.json(c.get("/api/v1/counters/" + counter).andExpect(status().isOk())).get("version").asLong();
    }

    /** TST-054: alterar targetDate recalcula; datas já registradas não reenviam, a nova data devida dispara. */
    @Test
    void alterar_target_date_nao_reenvia_data_registrada_e_dispara_a_nova() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        UUID user = userId(email);
        UUID counter = counter(user, "TARGET", "2026-10-01", "2026-11-20", "Viagem");
        rule(counter, "DAYS_BEFORE", 5); // devido em 2026-11-15
        String endpoint = subscribe(c);
        clock.set(TestInfra.DEFAULT_NOW);
        assertThat(job.runOnce()).isEqualTo(1);
        assertThat(deliveries()).isEqualTo(1);

        // meta adiada: a data devida passa a ser 2026-11-20; 11-15 já foi registrada
        c.patch("/api/v1/counters/" + counter, Map.of("targetDate", "2026-11-25", "expectedVersion", version(c, counter)))
                .andExpect(status().isOk());
        assertThat(job.runOnce()).isZero();
        assertThat(push.sent).hasSize(1);

        clock.set(TestInfra.DEFAULT_NOW.plus(Duration.ofDays(5))); // 2026-11-20 09:00
        assertThat(job.runOnce()).isEqualTo(1);
        assertThat(push.sent).hasSize(2);
        assertThat(deliveries()).isEqualTo(2);
        assertThat(job.runOnce()).isZero();

        // voltar a meta para 11-20 não reenvia 11-15 nem 11-20
        clock.set(TestInfra.DEFAULT_NOW);
        c.patch("/api/v1/counters/" + counter, Map.of("targetDate", "2026-11-20", "expectedVersion", version(c, counter)))
                .andExpect(status().isOk());
        assertThat(job.runOnce()).isZero();
        assertThat(push.sent).hasSize(2);
        assertThat(endpoint).isNotBlank();
    }

    /** TST-054: alterar startDate em CONTINUOUS recalcula marcos; marco já registrado não reenvia. */
    @Test
    void alterar_start_date_nao_reenvia_marco_registrado_e_dispara_o_novo() throws Exception {
        Setup s = milestone(); // marco de 30 dias em 2026-11-15
        clock.set(TestInfra.DEFAULT_NOW);
        assertThat(job.runOnce()).isEqualTo(1);

        // início adiado em 1 dia: o marco de 30 dias passa a ser 11-16; o de 11-15 continua registrado
        s.client().patch("/api/v1/counters/" + s.counter() + "/start-date",
                Map.of("startDate", "2026-10-17", "expectedVersion", version(s.client(), s.counter())))
                .andExpect(status().isOk());
        assertThat(job.runOnce()).isZero(); // marco agora em 11-16, ainda não devido
        assertThat(push.sent).hasSize(1);

        clock.set(TestInfra.DEFAULT_NOW.plus(Duration.ofDays(1))); // 2026-11-16 09:00
        assertThat(job.runOnce()).isEqualTo(1);
        assertThat(push.sent).hasSize(2);
        assertThat(deliveries()).isEqualTo(2);
        assertThat(job.runOnce()).isZero();
    }
}
