package app.contador;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.contador.auth.BrevoMailSender;
import app.contador.config.AppProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Envio pela API HTTP contra um servidor local que imita a Brevo (nada sai da máquina). */
class BrevoMailSenderTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final AtomicReference<String> apiKey = new AtomicReference<>();
    private final AtomicReference<String> body = new AtomicReference<>();
    private volatile int status = 201;
    private HttpServer server;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v3/smtp/email", ex -> {
            apiKey.set(ex.getRequestHeaders().getFirst("api-key"));
            body.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            ex.sendResponseHeaders(status, -1);
            ex.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private BrevoMailSender sender(String key) {
        var props = new AppProperties("0123456789012345678901234567890123456789", "http://localhost", "http://localhost", true,
                Duration.ofMinutes(15), Duration.ofDays(30), Duration.ofHours(24), Duration.ofHours(1), "brevo",
                "contador@example.com", null);
        return new BrevoMailSender(mapper, props, key, "http://127.0.0.1:" + server.getAddress().getPort() + "/v3/smtp/email");
    }

    @Test
    void envia_o_link_de_verificacao_com_a_chave_da_api() throws Exception {
        sender("chave-123").sendVerification("maria@example.com", "https://app.exemplo.com/verify-email?token=abc");

        assertThat(apiKey.get()).isEqualTo("chave-123");
        JsonNode json = mapper.readTree(body.get());
        assertThat(json.at("/sender/email").asText()).isEqualTo("contador@example.com");
        assertThat(json.at("/to/0/email").asText()).isEqualTo("maria@example.com");
        assertThat(json.get("subject").asText()).isEqualTo("Confirme seu e-mail");
        assertThat(json.get("textContent").asText()).contains("verify-email?token=abc").contains("24 horas");
    }

    @Test
    void envia_o_link_de_recuperacao() throws Exception {
        sender("k").sendPasswordReset("joao@example.com", "https://app.exemplo.com/reset-password?token=xyz");

        JsonNode json = mapper.readTree(body.get());
        assertThat(json.get("subject").asText()).isEqualTo("Recuperação de senha");
        assertThat(json.get("textContent").asText()).contains("reset-password?token=xyz").contains("1 hora");
    }

    @Test
    void resposta_de_erro_da_api_vira_excecao() {
        status = 401;
        assertThatThrownBy(() -> sender("k").sendVerification("a@example.com", "https://x"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("401");
    }

    @Test
    void sem_chave_a_aplicacao_nao_sobe() {
        assertThatThrownBy(() -> sender(" ")).isInstanceOf(IllegalStateException.class).hasMessageContaining("BREVO_API_KEY");
    }
}
