package app.contador;

import static org.assertj.core.api.Assertions.assertThat;

import app.contador.auth.SmtpMailSender;
import app.contador.config.AppProperties;
import com.icegreen.greenmail.junit5.GreenMailExtension;
import com.icegreen.greenmail.util.ServerSetupTest;
import jakarta.mail.internet.MimeMessage;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.springframework.mail.javamail.JavaMailSenderImpl;

/** Envio real por SMTP contra um servidor SMTP embutido (nada sai da máquina). */
class SmtpMailSenderTest {
    @RegisterExtension
    static GreenMailExtension smtp = new GreenMailExtension(ServerSetupTest.SMTP);

    private SmtpMailSender sender() {
        JavaMailSenderImpl mailer = new JavaMailSenderImpl();
        mailer.setHost("localhost");
        mailer.setPort(ServerSetupTest.SMTP.getPort());
        var props = new AppProperties("0123456789012345678901234567890123456789", "http://localhost", "http://localhost", true,
                Duration.ofMinutes(15), Duration.ofDays(30), Duration.ofHours(24), Duration.ofHours(1), "smtp",
                "no-reply@contador.test", null);
        return new SmtpMailSender(mailer, props);
    }

    @Test
    void envia_o_link_de_verificacao() throws Exception {
        sender().sendVerification("maria@example.com", "https://app.exemplo.com/verify-email?token=abc123");

        MimeMessage[] received = smtp.getReceivedMessages();
        assertThat(received).hasSize(1);
        MimeMessage m = received[0];
        assertThat(m.getAllRecipients()[0].toString()).isEqualTo("maria@example.com");
        assertThat(m.getFrom()[0].toString()).isEqualTo("no-reply@contador.test");
        assertThat(m.getSubject()).isEqualTo("Confirme seu e-mail");
        assertThat((String) m.getContent()).contains("https://app.exemplo.com/verify-email?token=abc123").contains("24 horas");
    }

    @Test
    void envia_o_link_de_recuperacao() throws Exception {
        sender().sendPasswordReset("joao@example.com", "https://app.exemplo.com/reset-password?token=xyz");

        MimeMessage m = smtp.getReceivedMessages()[0];
        assertThat(m.getSubject()).isEqualTo("Recuperação de senha");
        assertThat((String) m.getContent()).contains("reset-password?token=xyz").contains("1 hora");
    }
}
