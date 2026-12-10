package app.contador;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.contador.i18n.Messages;
import app.contador.reminder.ReminderDispatcher;
import app.contador.support.ApiClient;
import app.contador.support.IntegrationTest;
import app.contador.support.TestInfra.CapturingPushSender;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** RN030: idioma da conta (TST-097 a TST-099 e TST-103). */
class LanguageTest extends IntegrationTest {
    @Autowired CapturingPushSender push;
    @Autowired ReminderDispatcher job;

    @BeforeEach
    void clean() {
        push.reset();
        jdbc.sql("DELETE FROM reminder_rules").update();
    }

    private String register(Map<String, Object> extra) throws Exception {
        String email = newEmail();
        var body = new java.util.LinkedHashMap<String, Object>(Map.of("email", email, "password", PASSWORD));
        body.putAll(extra);
        client().post("/api/v1/auth/register", body).andExpect(status().isCreated());
        return email;
    }

    private String dbLanguage(String email) {
        return jdbc.sql("SELECT language FROM users WHERE email = :e").param("e", email).query(String.class).single();
    }

    // ---------- cadastro e PATCH ----------

    @Test
    void cadastro_grava_idioma_enviado_e_ausente_vira_en() throws Exception {
        for (String l : new String[] {"pt-BR", "en", "nl"}) {
            String email = register(Map.of("language", l));
            assertThat(dbLanguage(email)).isEqualTo(l);
            assertThat(mail.last("VERIFICATION", email).lang()).isEqualTo(l);
        }
        String email = register(Map.of());
        assertThat(dbLanguage(email)).isEqualTo("en");
        assertThat(mail.last("VERIFICATION", email).lang()).isEqualTo("en");
    }

    @Test
    void cadastro_com_idioma_invalido_e_400_e_nao_cria_conta() throws Exception {
        String email = newEmail();
        for (Object bad : new Object[] {"fr", "pt", "EN", "", "pt-br"}) {
            client().post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD, "language", bad))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("INVALID_LANGUAGE"));
        }
        assertThat(jdbc.sql("SELECT count(*) FROM users WHERE email = :e").param("e", email).query(Integer.class).single()).isZero();
    }

    @Test
    void patch_troca_idioma_e_get_e_export_devolvem() throws Exception {
        ApiClient c = verifiedUser();
        c.get("/api/v1/users/me").andExpect(jsonPath("$.language").value("pt-BR"));
        c.patch("/api/v1/users/me", Map.of("language", "nl")).andExpect(status().isOk()).andExpect(jsonPath("$.language").value("nl"));
        c.get("/api/v1/users/me").andExpect(jsonPath("$.language").value("nl"));
        c.get("/api/v1/users/me/export").andExpect(jsonPath("$.user.language").value("nl"));
        // outros campos continuam opcionais
        c.patch("/api/v1/users/me", Map.of("genericPushText", true)).andExpect(jsonPath("$.language").value("nl"));
    }

    @Test
    void patch_com_idioma_invalido_e_400_e_nao_altera() throws Exception {
        ApiClient c = verifiedUser();
        for (Object bad : new Object[] {"fr", "", 5, true}) {
            c.patch("/api/v1/users/me", Map.of("language", bad)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.codes[0]").value("INVALID_LANGUAGE"));
        }
        c.get("/api/v1/users/me").andExpect(jsonPath("$.language").value("pt-BR"));
    }

    // ---------- migração ----------

    @Test
    void conta_sem_idioma_informado_fica_pt_BR() {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO users (id, email, password_hash) VALUES (:id, :e, 'x')").param("id", id).param("e", newEmail()).update();
        assertThat(jdbc.sql("SELECT language FROM users WHERE id = :id").param("id", id).query(String.class).single()).isEqualTo("pt-BR");
    }

    // ---------- e-mails ----------

    @Test
    void textos_de_email_por_idioma_com_link_intacto_e_fallback() {
        String link = "https://app.exemplo.com/verify-email?token=abc";
        assertThat(Messages.get("pt-BR", "mail.verification.subject")).isEqualTo("Confirme seu e-mail");
        assertThat(Messages.get("pt-BR", "mail.verification.body", link)).contains(link).contains("24 horas");
        assertThat(Messages.get("en", "mail.verification.subject")).isEqualTo("Confirm your email");
        assertThat(Messages.get("en", "mail.verification.body", link)).contains(link).contains("24 hours");
        assertThat(Messages.get("nl", "mail.verification.subject")).isEqualTo("Bevestig je e-mailadres");
        assertThat(Messages.get("nl", "mail.verification.body", link)).contains(link).contains("24 uur");
        assertThat(Messages.get("pt-BR", "mail.reset.subject")).isEqualTo("Recuperação de senha");
        assertThat(Messages.get("en", "mail.reset.body", link)).contains(link).contains("1 hour");
        assertThat(Messages.get("nl", "mail.reset.body", link)).contains(link).contains("1 uur");
        // fallback: idioma desconhecido ou nulo cai em en
        assertThat(Messages.get("fr", "mail.reset.subject")).isEqualTo("Password reset");
        assertThat(Messages.get(null, "mail.reset.subject")).isEqualTo("Password reset");
    }

    @Test
    void esqueci_senha_sai_no_idioma_da_conta() throws Exception {
        String email = register(Map.of("language", "nl"));
        client().post("/api/v1/auth/forgot-password", Map.of("email", email)).andExpect(status().isAccepted());
        assertThat(mail.last("RESET", email).lang()).isEqualTo("nl");
    }

    // ---------- push ----------

    private record Fx(UUID user, String endpoint) {}

    private Fx account(String lang, boolean generic) throws Exception {
        String email = register(Map.of("language", lang));
        UUID user = jdbc.sql("SELECT id FROM users WHERE email = :e").param("e", email).query(UUID.class).single();
        jdbc.sql("UPDATE users SET generic_push_text = :g WHERE id = :u").param("g", generic).param("u", user).update();
        ApiClient c = client();
        c.post("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD)).andExpect(status().isOk());
        c.post("/api/v1/auth/verify-email", Map.of("token", mail.last("VERIFICATION", email).token())).andExpect(status().isNoContent());
        String endpoint = "https://fcm.googleapis.com/" + UUID.randomUUID();
        c.post("/api/v1/push/subscriptions", Map.of("endpoint", endpoint, "keys", Map.of("p256dh", "BPk-key_1", "auth", "auth_1")))
                .andExpect(status().isCreated());
        return new Fx(user, endpoint);
    }

    private UUID rule(UUID user, String type, String target, String kind, Integer value, String name) {
        UUID counter = UUID.randomUUID();
        jdbc.sql("INSERT INTO counters (id, user_id, name, type, start_date, target_date, timezone_id) "
                        + "VALUES (:id, :u, :n, :t, CAST(:s AS date), CAST(:g AS date), 'America/Sao_Paulo')")
                .param("id", counter).param("u", user).param("n", name).param("t", type)
                .param("s", "2026-10-16").param("g", target).update();
        jdbc.sql("INSERT INTO reminder_rules (id, counter_id, kind, value) VALUES (:id, :c, :k, :v)")
                .param("id", UUID.randomUUID()).param("c", counter).param("k", kind).param("v", value).update();
        return counter;
    }

    private JsonNode sent(String endpoint) throws Exception {
        var list = push.sent.stream().filter(s -> s.target().endpoint().equals(endpoint)).toList();
        assertThat(list).hasSize(1);
        return mapper.readTree(list.get(0).payload());
    }

    @Test
    void push_individual_nos_tres_idiomas() throws Exception {
        String[][] cases = {{"pt-BR", "Marco de 30 dias alcançado."}, {"en", "30-day milestone reached."},
                {"nl", "Mijlpaal van 30 dagen bereikt."}};
        for (String[] k : cases) {
            push.reset();
            jdbc.sql("DELETE FROM reminder_rules").update();
            Fx f = account(k[0], false);
            rule(f.user(), "CONTINUOUS", null, "MILESTONE", 30, "Sem fumar");
            job.runOnce();
            JsonNode p = sent(f.endpoint());
            assertThat(p.get("lang").asText()).isEqualTo(k[0]);
            assertThat(p.get("title").asText()).isEqualTo("Sem fumar");
            assertThat(p.get("body").asText()).isEqualTo(k[1]);
        }
    }

    @Test
    void push_generico_e_agrupado_nos_tres_idiomas() throws Exception {
        String[][] cases = {{"pt-BR", "Lembrete", "Você tem um lembrete.", "Lembretes", "Você tem 2 lembretes.", "2 lembretes: A, B"},
                {"en", "Reminder", "You have a reminder.", "Reminders", "You have 2 reminders.", "2 reminders: A, B"},
                {"nl", "Herinnering", "Je hebt een herinnering.", "Herinneringen", "Je hebt 2 herinneringen.", "2 herinneringen: A, B"}};
        for (String[] k : cases) {
            // genérico individual
            push.reset();
            jdbc.sql("DELETE FROM reminder_rules").update();
            Fx g = account(k[0], true);
            rule(g.user(), "CONTINUOUS", null, "MILESTONE", 30, "Segredo");
            job.runOnce();
            JsonNode p = sent(g.endpoint());
            assertThat(p.get("lang").asText()).isEqualTo(k[0]);
            assertThat(p.get("title").asText()).isEqualTo(k[1]);
            assertThat(p.get("body").asText()).isEqualTo(k[2]);
            assertThat(push.sent.get(0).payload()).doesNotContain("Segredo");
            // agrupado, genérico e não genérico
            for (boolean generic : new boolean[] {true, false}) {
                push.reset();
                jdbc.sql("DELETE FROM reminder_rules").update();
                Fx f = account(k[0], generic);
                rule(f.user(), "CONTINUOUS", null, "MILESTONE", 30, "A");
                rule(f.user(), "CONTINUOUS", null, "MILESTONE", 30, "B");
                job.runOnce();
                JsonNode q = sent(f.endpoint());
                assertThat(q.get("title").asText()).isEqualTo(k[3]);
                assertThat(q.get("body").asText()).isEqualTo(generic ? k[4] : k[5]);
                assertThat(q.get("lang").asText()).isEqualTo(k[0]);
            }
        }
    }

    @Test
    void frases_por_tipo_de_regra_nos_tres_idiomas() {
        // faltando X dias, dia da meta, marco, aniversário (o disparo por tipo é coberto em ReminderDispatcherTest)
        assertThat(Messages.get("pt-BR", "push.daysLeft.one")).isEqualTo("Falta 1 dia para a meta.");
        assertThat(Messages.get("pt-BR", "push.daysLeft.other", 3)).isEqualTo("Faltam 3 dias para a meta.");
        assertThat(Messages.get("pt-BR", "push.onTarget")).isEqualTo("Hoje é o dia da meta.");
        assertThat(Messages.get("pt-BR", "push.anniversary.yearly")).isEqualTo("Aniversário anual da contagem.");
        assertThat(Messages.get("en", "push.daysLeft.one")).isEqualTo("1 day left until your goal.");
        assertThat(Messages.get("en", "push.daysLeft.other", 3)).isEqualTo("3 days left until your goal.");
        assertThat(Messages.get("en", "push.onTarget")).isEqualTo("Today is your goal day.");
        assertThat(Messages.get("en", "push.anniversary.months", 6)).isEqualTo("6-month anniversary of your count.");
        assertThat(Messages.get("nl", "push.daysLeft.one")).isEqualTo("Nog 1 dag tot je doel.");
        assertThat(Messages.get("nl", "push.daysLeft.other", 3)).isEqualTo("Nog 3 dagen tot je doel.");
        assertThat(Messages.get("nl", "push.onTarget")).isEqualTo("Vandaag is de dag van je doel.");
        assertThat(Messages.get("nl", "push.anniversary.months", 6)).isEqualTo("Je teller bestaat 6 maanden.");
    }
}
