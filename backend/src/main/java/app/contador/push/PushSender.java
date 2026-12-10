package app.contador.push;

/** Envio de uma notificação Web Push a uma subscription (RN028). Implementações não registram dados pessoais. */
public interface PushSender {
    enum Result {
        /** Aceita pelo serviço de push. */
        OK,
        /** 404/410: a subscription não existe mais e deve ser removida. */
        GONE,
        /** Falha transitória ou de configuração; nada é removido. */
        FAILED
    }

    record Target(String endpoint, String p256dh, String auth) {}

    Result send(Target target, String payloadJson);
}
