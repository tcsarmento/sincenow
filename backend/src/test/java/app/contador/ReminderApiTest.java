package app.contador;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.contador.support.ApiClient;
import app.contador.support.IntegrationTest;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ReminderApiTest extends IntegrationTest {
    private static final String SP = "America/Sao_Paulo";

    private String counter(ApiClient c, String type) throws Exception {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", UUID.randomUUID().toString());
        m.put("name", "Contador");
        m.put("type", type);
        m.put("startDate", "2026-01-01");
        if (type.equals("TARGET")) m.put("targetDate", "2026-12-31");
        m.put("timezoneId", SP);
        return c.json(c.post("/api/v1/counters", m).andExpect(status().isCreated())).get("id").asText();
    }

    private Map<String, Object> subscription(String endpoint) {
        return Map.of("endpoint", endpoint, "keys", Map.of("p256dh", "BPk-key_1", "auth", "auth_1"));
    }

    // ---------- regras ----------

    @Test
    void crud_de_regra_com_horario_padrao() throws Exception {
        ApiClient c = verifiedUser();
        String id = counter(c, "CONTINUOUS");
        var created = c.json(c.post("/api/v1/counters/" + id + "/reminders", Map.of("kind", "MILESTONE", "value", 30))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.timeOfDay").value("09:00"))
                .andExpect(jsonPath("$.enabled").value(true)));
        String rule = created.get("id").asText();
        c.get("/api/v1/counters/" + id + "/reminders").andExpect(jsonPath("$.length()").value(1));
        c.patch("/api/v1/counters/" + id + "/reminders/" + rule, Map.of("enabled", false, "timeOfDay", "20:30", "value", 100))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false))
                .andExpect(jsonPath("$.timeOfDay").value("20:30")).andExpect(jsonPath("$.value").value(100));
        c.delete("/api/v1/counters/" + id + "/reminders/" + rule).andExpect(status().isNoContent());
        c.get("/api/v1/counters/" + id + "/reminders").andExpect(jsonPath("$.length()").value(0));
        c.delete("/api/v1/counters/" + id + "/reminders/" + rule).andExpect(status().isNotFound());
    }

    @Test
    void quinta_regra_aceita_sexta_rejeitada_com_422() throws Exception {
        ApiClient c = verifiedUser();
        String id = counter(c, "CONTINUOUS");
        for (int v = 1; v <= 5; v++) {
            c.post("/api/v1/counters/" + id + "/reminders", Map.of("kind", "MILESTONE", "value", v * 10)).andExpect(status().isCreated());
        }
        c.post("/api/v1/counters/" + id + "/reminders", Map.of("kind", "MILESTONE", "value", 99))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("REMINDER_LIMIT"));
        // o limite é por contador
        String other = counter(c, "CONTINUOUS");
        c.post("/api/v1/counters/" + other + "/reminders", Map.of("kind", "MILESTONE", "value", 7)).andExpect(status().isCreated());
    }

    @Test
    void valida_tipo_valor_e_horario() throws Exception {
        ApiClient c = verifiedUser();
        String open = counter(c, "CONTINUOUS");
        String target = counter(c, "TARGET");
        String u = "/api/v1/counters/" + open + "/reminders";
        c.post(u, Map.of("kind", "ON_TARGET")).andExpect(status().isBadRequest());
        c.post(u, Map.of("kind", "NOPE", "value", 1)).andExpect(status().isBadRequest());
        c.post(u, Map.of("kind", "MILESTONE")).andExpect(status().isBadRequest());
        c.post(u, Map.of("kind", "MILESTONE", "value", 0)).andExpect(status().isBadRequest());
        c.post(u, Map.of("kind", "MILESTONE", "value", 5, "timeOfDay", "25:00")).andExpect(status().isBadRequest());
        c.post(u, Map.of("kind", "MILESTONE", "value", 5, "timeOfDay", "9:00")).andExpect(status().isBadRequest());
        String t = "/api/v1/counters/" + target + "/reminders";
        c.post(t, Map.of("kind", "MILESTONE", "value", 5)).andExpect(status().isBadRequest());
        c.post(t, Map.of("kind", "ON_TARGET", "value", 5)).andExpect(status().isBadRequest());
        c.post(t, Map.of("kind", "ON_TARGET")).andExpect(status().isCreated());
        c.post(t, Map.of("kind", "DAYS_BEFORE", "value", 3)).andExpect(status().isCreated());
    }

    @Test
    void contador_ou_regra_alheia_e_404() throws Exception {
        ApiClient owner = verifiedUser();
        ApiClient other = verifiedUser();
        String id = counter(owner, "CONTINUOUS");
        String rule = owner.json(owner.post("/api/v1/counters/" + id + "/reminders", Map.of("kind", "MILESTONE", "value", 7)))
                .get("id").asText();
        String base = "/api/v1/counters/" + id + "/reminders";
        other.get(base).andExpect(status().isNotFound());
        other.post(base, Map.of("kind", "MILESTONE", "value", 7)).andExpect(status().isNotFound());
        other.patch(base + "/" + rule, Map.of("enabled", false)).andExpect(status().isNotFound());
        other.delete(base + "/" + rule).andExpect(status().isNotFound());
        // regra do dono usada com um contador do próprio outro usuário também é 404
        String mine = counter(other, "CONTINUOUS");
        other.patch("/api/v1/counters/" + mine + "/reminders/" + rule, Map.of("enabled", false)).andExpect(status().isNotFound());
        owner.get(base).andExpect(jsonPath("$[0].enabled").value(true));
    }

    // ---------- push ----------

    @Test
    void visitante_nao_registra_push() throws Exception {
        ApiClient visitor = client();
        visitor.post("/api/v1/push/subscriptions", subscription("https://fcm.googleapis.com/a")).andExpect(status().isUnauthorized());
        visitor.get("/api/v1/push/subscriptions").andExpect(status().isUnauthorized());
        visitor.get("/api/v1/push/vapid-public-key").andExpect(status().isUnauthorized());
        visitor.get("/api/v1/counters/" + UUID.randomUUID() + "/reminders").andExpect(status().isUnauthorized());
    }

    @Test
    void chave_publica_vapid_vem_da_configuracao() throws Exception {
        verifiedUser().get("/api/v1/push/vapid-public-key").andExpect(status().isOk())
                .andExpect(jsonPath("$.publicKey").value("test-public-key"));
    }

    @Test
    void registra_lista_e_remove_dispositivo_sem_expor_chaves() throws Exception {
        ApiClient c = verifiedUser();
        String endpoint = "https://fcm.googleapis.com/" + UUID.randomUUID();
        String id = c.json(c.post("/api/v1/push/subscriptions", subscription(endpoint)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.endpoint").doesNotExist()).andExpect(jsonPath("$.keys").doesNotExist())).get("id").asText();
        c.post("/api/v1/push/subscriptions", subscription(endpoint)).andExpect(status().isCreated());
        c.get("/api/v1/push/subscriptions").andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(id));
        c.delete("/api/v1/push/subscriptions/" + id).andExpect(status().isNoContent());
        c.get("/api/v1/push/subscriptions").andExpect(jsonPath("$.length()").value(0));
        c.delete("/api/v1/push/subscriptions/" + id).andExpect(status().isNotFound());
    }

    @Test
    void dispositivo_alheio_e_404_e_entrada_invalida_e_400() throws Exception {
        ApiClient a = verifiedUser();
        ApiClient b = verifiedUser();
        String id = a.json(a.post("/api/v1/push/subscriptions", subscription("https://fcm.googleapis.com/" + UUID.randomUUID()))).get("id").asText();
        b.delete("/api/v1/push/subscriptions/" + id).andExpect(status().isNotFound());
        b.get("/api/v1/push/subscriptions").andExpect(jsonPath("$.length()").value(0));
        a.get("/api/v1/push/subscriptions").andExpect(jsonPath("$.length()").value(1));
        b.post("/api/v1/push/subscriptions", subscription("http://fcm.googleapis.com/x")).andExpect(status().isBadRequest());
        b.post("/api/v1/push/subscriptions", subscription("https://localhost/x")).andExpect(status().isBadRequest());
        b.post("/api/v1/push/subscriptions", subscription("https://169.254.169.254/x")).andExpect(status().isBadRequest());
        b.post("/api/v1/push/subscriptions", Map.of("endpoint", "https://fcm.googleapis.com/y")).andExpect(status().isBadRequest());
        b.post("/api/v1/push/subscriptions", Map.of("endpoint", "https://fcm.googleapis.com/y", "keys", Map.of("p256dh", "", "auth", "a")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void endpoint_fora_da_allowlist_porta_diferente_e_ip_literal_sao_rejeitados() throws Exception {
        ApiClient c = verifiedUser();
        String path = "/api/v1/push/subscriptions";
        c.post(path, subscription("https://push.example.com/x")).andExpect(status().isBadRequest());
        c.post(path, subscription("https://evilfcm.googleapis.com.attacker.io/x")).andExpect(status().isBadRequest());
        c.post(path, subscription("https://notfcm.googleapis.com/x")).andExpect(status().isBadRequest());
        c.post(path, subscription("https://fcm.googleapis.com:8443/x")).andExpect(status().isBadRequest());
        c.post(path, subscription("https://10.0.0.1/x")).andExpect(status().isBadRequest());
        c.post(path, subscription("https://[::1]/x")).andExpect(status().isBadRequest());
        c.post(path, subscription("https://fcm.googleapis.com:443/ok")).andExpect(status().isCreated());
        c.post(path, subscription("https://updates.push.services.mozilla.com/wpush/" + UUID.randomUUID())).andExpect(status().isCreated());
        c.post(path, subscription("https://web.push.apple.com/" + UUID.randomUUID())).andExpect(status().isCreated());
    }

    @Test
    void limite_de_10_dispositivos_remove_o_mais_antigo() throws Exception {
        ApiClient c = verifiedUser();
        String first = null;
        for (int i = 0; i < 10; i++) {
            String id = c.json(c.post("/api/v1/push/subscriptions", subscription("https://fcm.googleapis.com/" + UUID.randomUUID()))
                    .andExpect(status().isCreated())).get("id").asText();
            if (i == 0) first = id;
        }
        jdbc.sql("UPDATE push_subscriptions SET last_seen_at = TIMESTAMP '2000-01-01 00:00:00+00' WHERE id = :id")
                .param("id", UUID.fromString(first)).update();
        String last = c.json(c.post("/api/v1/push/subscriptions", subscription("https://fcm.googleapis.com/" + UUID.randomUUID()))
                .andExpect(status().isCreated())).get("id").asText();
        var list = c.json(c.get("/api/v1/push/subscriptions").andExpect(jsonPath("$.length()").value(10)));
        assertThat(list.toString()).doesNotContain(first).contains(last);
    }

    @Test
    void rate_limit_em_push_e_em_lembretes() throws Exception {
        ApiClient c = verifiedUser();
        for (int i = 0; i < 30; i++) c.get("/api/v1/push/subscriptions").andExpect(status().isOk());
        c.get("/api/v1/push/subscriptions").andExpect(status().isTooManyRequests());
        String id = counter(c, "CONTINUOUS");
        // a criação do contador não conta; só /reminders
        for (int i = 0; i < 60; i++) c.get("/api/v1/counters/" + id + "/reminders").andExpect(status().isOk());
        c.get("/api/v1/counters/" + id + "/reminders").andExpect(status().isTooManyRequests());
        // outro usuário não é afetado
        verifiedUser().get("/api/v1/push/subscriptions").andExpect(status().isOk());
    }

    @Test
    void exportacao_inclui_regras_sem_subscriptions_nem_chaves() throws Exception {
        ApiClient c = verifiedUser();
        String id = counter(c, "CONTINUOUS");
        c.post("/api/v1/counters/" + id + "/reminders", Map.of("kind", "MILESTONE", "value", 30, "timeOfDay", "20:15"))
                .andExpect(status().isCreated());
        c.post("/api/v1/push/subscriptions", subscription("https://fcm.googleapis.com/" + UUID.randomUUID())).andExpect(status().isCreated());
        ApiClient other = verifiedUser();
        String otherId = counter(other, "CONTINUOUS");
        other.post("/api/v1/counters/" + otherId + "/reminders", Map.of("kind", "MILESTONE", "value", 7)).andExpect(status().isCreated());
        var export = c.json(c.get("/api/v1/users/me/export").andExpect(status().isOk())
                .andExpect(jsonPath("$.reminderRules.length()").value(1))
                .andExpect(jsonPath("$.reminderRules[0].counterId").value(id))
                .andExpect(jsonPath("$.reminderRules[0].kind").value("MILESTONE"))
                .andExpect(jsonPath("$.reminderRules[0].value").value(30))
                .andExpect(jsonPath("$.reminderRules[0].timeOfDay").value("20:15"))
                .andExpect(jsonPath("$.reminderRules[0].enabled").value(true)));
        assertThat(export.toString()).doesNotContain("p256dh").doesNotContain("endpoint").doesNotContain("fcm.googleapis.com");
    }

    // ---------- exclusão de conta (TST-064) ----------

    @Test
    void excluir_conta_apaga_regras_e_subscriptions() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        String id = counter(c, "CONTINUOUS");
        c.post("/api/v1/counters/" + id + "/reminders", Map.of("kind", "MILESTONE", "value", 7)).andExpect(status().isCreated());
        c.post("/api/v1/push/subscriptions", subscription("https://fcm.googleapis.com/" + UUID.randomUUID())).andExpect(status().isCreated());
        UUID user = jdbc.sql("SELECT id FROM users WHERE email = :e").param("e", email).query(UUID.class).single();
        assertThat(jdbc.sql("SELECT count(*) FROM push_subscriptions WHERE user_id = :u").param("u", user).query(Integer.class).single()).isEqualTo(1);

        c.delete("/api/v1/users/me").andExpect(status().isNoContent());

        assertThat(jdbc.sql("SELECT count(*) FROM push_subscriptions WHERE user_id = :u").param("u", user).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM reminder_rules WHERE counter_id = :c").param("c", UUID.fromString(id)).query(Integer.class).single()).isZero();
    }

    @Test
    void patch_users_me_grava_preferencia_e_get_devolve() throws Exception {
        ApiClient c = verifiedUser();
        c.get("/api/v1/users/me").andExpect(status().isOk()).andExpect(jsonPath("$.genericPushText").value(false));
        c.patch("/api/v1/users/me", Map.of("genericPushText", true)).andExpect(status().isOk())
                .andExpect(jsonPath("$.genericPushText").value(true));
        c.get("/api/v1/users/me").andExpect(jsonPath("$.genericPushText").value(true));
        c.patch("/api/v1/users/me", Map.of("genericPushText", false)).andExpect(status().isOk())
                .andExpect(jsonPath("$.genericPushText").value(false));
    }

    @Test
    void patch_users_me_valida_tipo_e_exige_autenticacao() throws Exception {
        ApiClient c = verifiedUser();
        c.patch("/api/v1/users/me", Map.of("genericPushText", "talvez")).andExpect(status().isBadRequest());
        c.patch("/api/v1/users/me", Map.of("genericPushText", 1)).andExpect(status().isBadRequest());
        c.patch("/api/v1/users/me", Map.of()).andExpect(status().isBadRequest());
        c.get("/api/v1/users/me").andExpect(jsonPath("$.genericPushText").value(false));
        client().patch("/api/v1/users/me", Map.of("genericPushText", true)).andExpect(status().isUnauthorized());
    }
}
