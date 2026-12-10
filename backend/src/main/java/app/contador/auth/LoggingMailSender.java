package app.contador.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Só para desenvolvimento (app.mail-mode=log): escreve o link no log para ser copiado.
 * Não registra o endereço do destinatário (RN025). Em produção, use uma implementação real.
 */
@Component
@ConditionalOnProperty(name = "app.mail-mode", havingValue = "log")
public class LoggingMailSender implements MailSender {
    private static final Logger log = LoggerFactory.getLogger(LoggingMailSender.class);

    @Override
    public void sendVerification(String to, String link, String lang) {
        log.info("[DEV MAIL] Link de verificação: {}", link);
    }

    @Override
    public void sendPasswordReset(String to, String link, String lang) {
        log.info("[DEV MAIL] Link de recuperação de senha: {}", link);
    }
}
