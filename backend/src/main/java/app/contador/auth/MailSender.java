package app.contador.auth;

import app.contador.i18n.Messages;

/**
 * Envio de e-mails transacionais, no idioma da conta (RN030). Provedor ainda indefinido (ver 09-pendencias.md):
 * trocar só a implementação.
 */
public interface MailSender {
    void sendVerification(String to, String link, String lang);

    void sendPasswordReset(String to, String link, String lang);

    default void sendVerification(String to, String link) {
        sendVerification(to, link, Messages.PT_BR);
    }

    default void sendPasswordReset(String to, String link) {
        sendPasswordReset(to, link, Messages.PT_BR);
    }
}
