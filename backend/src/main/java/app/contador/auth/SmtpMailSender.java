package app.contador.auth;

import app.contador.config.AppProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/**
 * Envio real por SMTP (app.mail-mode=smtp). Configure o servidor por SPRING_MAIL_HOST, _PORT, _USERNAME e _PASSWORD;
 * sem SPRING_MAIL_HOST a aplicação nem sobe (falha cedo, em vez de perder e-mails em silêncio).
 * Texto simples, sem HTML: o link vai como texto e não há conteúdo do usuário no corpo.
 */
@Component
@ConditionalOnProperty(name = "app.mail-mode", havingValue = "smtp")
public class SmtpMailSender implements MailSender {
    private final JavaMailSender mailer;
    private final AppProperties props;

    public SmtpMailSender(JavaMailSender mailer, AppProperties props) {
        this.mailer = mailer;
        this.props = props;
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
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(props.mailFrom());
        message.setTo(to);
        message.setSubject(subject);
        message.setText(text);
        mailer.send(message);
    }
}
