package app.contador.auth;

/** Envio de e-mails transacionais. Provedor ainda indefinido (ver 09-pendencias.md): trocar só a implementação. */
public interface MailSender {
    void sendVerification(String to, String link);

    void sendPasswordReset(String to, String link);
}
