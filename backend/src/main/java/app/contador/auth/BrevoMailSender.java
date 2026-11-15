package app.contador.auth;

import app.contador.config.AppProperties;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Envio pela API HTTP da Brevo (app.mail-mode=brevo), para hospedagens que bloqueiam SMTP (ex.: Render gratuito).
 * Configure BREVO_API_KEY e APP_MAIL_FROM (o remetente precisa estar verificado na Brevo); sem a chave a aplicação nem sobe.
 * Texto simples, como no SMTP.
 */
@Component
@ConditionalOnProperty(name = "app.mail-mode", havingValue = "brevo")
public class BrevoMailSender implements MailSender {
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final ObjectMapper mapper;
    private final AppProperties props;
    private final String apiKey;
    private final URI url;

    public BrevoMailSender(ObjectMapper mapper, AppProperties props,
                           @Value("${app.brevo.api-key:}") String apiKey,
                           @Value("${app.brevo.url:https://api.brevo.com/v3/smtp/email}") String url) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("BREVO_API_KEY (app.brevo.api-key) é obrigatório com app.mail-mode=brevo");
        }
        this.mapper = mapper;
        this.props = props;
        this.apiKey = apiKey;
        this.url = URI.create(url);
    }

    @Override
    public void sendVerification(String to, String link) {
        send(to, "Confirme seu e-mail",
                "Olá!\n\nPara confirmar seu e-mail e ativar a sincronização, abra o link abaixo (vale por 24 horas):\n\n"
                        + link + "\n\nSe você não criou uma conta, ignore esta mensagem.");
    }

    @Override
    public void sendPasswordReset(String to, String link) {
        send(to, "Recuperação de senha",
                "Olá!\n\nPara criar uma nova senha, abra o link abaixo (vale por 1 hora):\n\n"
                        + link + "\n\nSe você não pediu a recuperação, ignore esta mensagem; sua senha continua a mesma.");
    }

    private void send(String to, String subject, String text) {
        try {
            String body = mapper.writeValueAsString(Map.of(
                    "sender", Map.of("email", props.mailFrom(), "name", "Contador"),
                    "to", List.of(Map.of("email", to)),
                    "subject", subject,
                    "textContent", text));
            HttpRequest req = HttpRequest.newBuilder(url)
                    .timeout(Duration.ofSeconds(10))
                    .header("api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<Void> res = http.send(req, HttpResponse.BodyHandlers.discarding());
            if (res.statusCode() / 100 != 2) {
                throw new IllegalStateException("Brevo respondeu HTTP " + res.statusCode());
            }
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Falha ao montar o e-mail", e);
        } catch (IOException e) {
            throw new IllegalStateException("Falha ao chamar a Brevo", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Envio interrompido", e);
        }
    }
}
