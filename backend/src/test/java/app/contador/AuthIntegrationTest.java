package app.contador;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.contador.support.ApiClient;
import app.contador.support.IntegrationTest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;

class AuthIntegrationTest extends IntegrationTest {

    @Test
    void TST_011_030_cadastro_cria_conta_e_cookies_seguros() throws Exception {
        String email = newEmail();
        ApiClient c = client();
        var res = c.post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.emailVerified").value(false));

        List<String> cookies = res.andReturn().getResponse().getHeaders(HttpHeaders.SET_COOKIE);
        assertThat(cookies).hasSize(2);
        for (String cookie : cookies) {
            assertThat(cookie).contains("HttpOnly").contains("Secure").contains("SameSite=Lax");
        }
        assertThat(cookies.stream().filter(s -> s.startsWith("refresh_token")).findFirst().orElseThrow())
                .contains("Path=/api/v1/auth");
        assertThat(mail.last("VERIFICATION", email)).isNotNull();
        // o hash da senha nunca é a senha
        String hash = jdbc.sql("SELECT password_hash FROM users WHERE email = :e").param("e", email).query(String.class).single();
        assertThat(hash).startsWith("$argon2id$").doesNotContain(PASSWORD);
    }

    @Test
    void TST_012_cadastro_com_email_duplicado() throws Exception {
        String email = newEmail();
        client().post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD)).andExpect(status().isCreated());
        client().post("/api/v1/auth/register", Map.of("email", email.toUpperCase(), "password", PASSWORD))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EMAIL_TAKEN"));
    }

    @Test
    void cadastro_rejeita_senha_fraca_e_email_invalido() throws Exception {
        client().post("/api/v1/auth/register", Map.of("email", newEmail(), "password", "curta"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("PASSWORD_TOO_SHORT"));
        client().post("/api/v1/auth/register", Map.of("email", newEmail(), "password", "password123"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("PASSWORD_TOO_COMMON"));
        client().post("/api/v1/auth/register", Map.of("email", "isso-nao-e-email", "password", PASSWORD))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("INVALID_EMAIL"));
    }

    @Test
    void TST_013_senha_incorreta_e_conta_inexistente_respondem_igual() throws Exception {
        String email = newEmail();
        client().post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD));

        var wrongPassword = client().post("/api/v1/auth/login", Map.of("email", email, "password", "senha-errada-123"))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        var unknown = client().post("/api/v1/auth/login", Map.of("email", newEmail(), "password", PASSWORD))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        assertThat(wrongPassword).isEqualTo(unknown);
    }

    @Test
    void login_correto_autentica() throws Exception {
        String email = newEmail();
        client().post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD));
        ApiClient c = client();
        c.post("/api/v1/auth/login", Map.of("email", email.toUpperCase(), "password", PASSWORD)).andExpect(status().isOk());
        c.get("/api/v1/users/me").andExpect(status().isOk()).andExpect(jsonPath("$.email").value(email));
    }

    @Test
    void TST_027_excesso_de_tentativas_bloqueia() throws Exception {
        String email = newEmail();
        client().post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD));
        ApiClient c = client();
        for (int i = 0; i < 5; i++) {
            c.post("/api/v1/auth/login", Map.of("email", email, "password", "errada-errada-1")).andExpect(status().isUnauthorized());
        }
        // mesmo com a senha certa, a sexta tentativa na janela é barrada
        c.post("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD)).andExpect(status().isTooManyRequests());
    }

    @Test
    void TST_014_029_recuperacao_de_senha() throws Exception {
        String email = newEmail();
        ApiClient user = client();
        user.post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD));
        String oldRefresh = user.cookie("refresh_token");

        // mesma resposta exista a conta ou não
        ApiClient c = client();
        c.post("/api/v1/auth/forgot-password", Map.of("email", email)).andExpect(status().isAccepted());
        c.post("/api/v1/auth/forgot-password", Map.of("email", newEmail())).andExpect(status().isAccepted());

        String token = mail.last("RESET", email).token();
        c.post("/api/v1/auth/reset-password", Map.of("token", token, "newPassword", "outra-senha-segura-456"))
                .andExpect(status().isNoContent());

        client().post("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD)).andExpect(status().isUnauthorized());
        client().post("/api/v1/auth/login", Map.of("email", email, "password", "outra-senha-segura-456")).andExpect(status().isOk());

        // token só vale uma vez e as sessões antigas foram revogadas
        c.post("/api/v1/auth/reset-password", Map.of("token", token, "newPassword", "mais-uma-senha-789-x"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_TOKEN"));
        ApiClient stale = client();
        stale.setCookie("refresh_token", oldRefresh);
        stale.post("/api/v1/auth/refresh", null).andExpect(status().isUnauthorized());
    }

    @Test
    void token_de_recuperacao_expira() throws Exception {
        String email = newEmail();
        client().post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD));
        ApiClient c = client();
        c.post("/api/v1/auth/forgot-password", Map.of("email", email));
        clock.set(clock.instant().plusSeconds(2 * 3600));
        c.post("/api/v1/auth/reset-password", Map.of("token", mail.last("RESET", email).token(), "newPassword", "nova-senha-segura-1"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void verificacao_de_email() throws Exception {
        String email = newEmail();
        ApiClient c = client();
        c.post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD));
        c.get("/api/v1/users/me").andExpect(jsonPath("$.emailVerified").value(false));
        c.post("/api/v1/auth/verify-email", Map.of("token", "token-invalido")).andExpect(status().isBadRequest());

        c.post("/api/v1/auth/verify-email", Map.of("token", mail.last("VERIFICATION", email).token())).andExpect(status().isNoContent());
        c.get("/api/v1/users/me").andExpect(jsonPath("$.emailVerified").value(true));
    }

    @Test
    void reenvio_de_verificacao_gera_novo_link() throws Exception {
        String email = newEmail();
        ApiClient c = client();
        c.post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD));
        String first = mail.last("VERIFICATION", email).token();
        c.post("/api/v1/auth/resend-verification", null).andExpect(status().isAccepted());
        String second = mail.last("VERIFICATION", email).token();
        assertThat(second).isNotEqualTo(first);
        c.post("/api/v1/auth/verify-email", Map.of("token", first)).andExpect(status().isBadRequest());
        c.post("/api/v1/auth/verify-email", Map.of("token", second)).andExpect(status().isNoContent());
    }

    @Test
    void refresh_rotaciona_e_reuso_revoga_tudo() throws Exception {
        ApiClient c = verifiedUser();
        String first = c.cookie("refresh_token");
        c.post("/api/v1/auth/refresh", null).andExpect(status().isOk());
        String second = c.cookie("refresh_token");
        assertThat(second).isNotEqualTo(first);

        // reapresentar o token antigo é tratado como roubo: nem o novo sobrevive
        ApiClient thief = client();
        thief.setCookie("refresh_token", first);
        thief.post("/api/v1/auth/refresh", null).andExpect(status().isUnauthorized());
        c.post("/api/v1/auth/refresh", null).andExpect(status().isUnauthorized());
    }

    @Test
    void logout_revoga_o_refresh_token() throws Exception {
        ApiClient c = verifiedUser();
        String refresh = c.cookie("refresh_token");
        c.post("/api/v1/auth/logout", null).andExpect(status().isNoContent());
        assertThat(c.hasCookie("access_token")).isFalse();

        ApiClient again = client();
        again.setCookie("refresh_token", refresh);
        again.post("/api/v1/auth/refresh", null).andExpect(status().isUnauthorized());
    }

    @Test
    void access_token_expira() throws Exception {
        ApiClient c = verifiedUser();
        c.get("/api/v1/users/me").andExpect(status().isOk());
        clock.set(clock.instant().plusSeconds(16 * 60));
        c.get("/api/v1/users/me").andExpect(status().isUnauthorized());
    }

    @Test
    void TST_031_sem_cabecalho_csrf_a_requisicao_e_rejeitada() throws Exception {
        ApiClient c = client();
        c.csrf = false;
        c.post("/api/v1/auth/login", Map.of("email", newEmail(), "password", PASSWORD))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_REJECTED"));
        // leitura não exige o cabeçalho
        c.get("/actuator/health").andExpect(status().isOk());
    }

    @Test
    void TST_032_sem_email_verificado_nao_ha_acesso_aos_contadores() throws Exception {
        ApiClient c = client();
        c.post("/api/v1/auth/register", Map.of("email", newEmail(), "password", PASSWORD));
        c.get("/api/v1/counters").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        c.post("/api/v1/sync/events", Map.of()).andExpect(status().isForbidden());
    }

    @Test
    void sem_login_a_api_responde_401() throws Exception {
        client().get("/api/v1/counters").andExpect(status().isUnauthorized());
        client().get("/api/v1/users/me").andExpect(status().isUnauthorized());
    }

    @Test
    void TST_033_payload_acima_do_limite_e_rejeitado() throws Exception {
        ApiClient c = verifiedUser();
        byte[] big = new byte[1_048_577];
        java.util.Arrays.fill(big, (byte) ' ');
        c.send("POST", "/api/v1/sync/events", big, Map.of()).andExpect(status().isPayloadTooLarge());
    }

    @Test
    void TST_036_cabecalhos_de_seguranca() throws Exception {
        client().get("/api/v1/users/me")
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
    }
}
