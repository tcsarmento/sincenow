package app.contador.push;

import java.security.Security;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Web Push com VAPID (app.push.mode=webpush). Sem chaves configuradas, não envia (FAILED) e avisa uma vez. */
@Component
@ConditionalOnProperty(name = "app.push.mode", havingValue = "webpush", matchIfMissing = true)
public class WebPushSender implements PushSender {
    private static final Logger log = LoggerFactory.getLogger(WebPushSender.class);
    private static final int TTL_SECONDS = 24 * 3600;

    private final PushService service;
    /** Sem seguir redirects (o endpoint validado não pode levar o servidor a outro destino) e com timeouts. */
    private final org.apache.http.client.HttpClient http = org.apache.http.impl.client.HttpClients.custom()
            .disableRedirectHandling()
            .setDefaultRequestConfig(org.apache.http.client.config.RequestConfig.custom()
                    .setConnectTimeout(5000).setSocketTimeout(10000).setConnectionRequestTimeout(5000)
                    .setRedirectsEnabled(false).build())
            .build();

    public WebPushSender(PushProperties props) throws Exception {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
        if (props.vapidConfigured()) {
            this.service = new PushService(props.vapidPublicKey(), props.vapidPrivateKey(), props.vapidSubject());
        } else {
            this.service = null;
            log.warn("VAPID não configurado (APP_PUSH_VAPID_PUBLIC_KEY/PRIVATE_KEY): lembretes push desativados");
        }
    }

    @Override
    public Result send(Target t, String payloadJson) {
        if (service == null) return Result.FAILED;
        try {
            var notification = new Notification(t.endpoint(), t.p256dh(), t.auth(),
                    payloadJson.getBytes(java.nio.charset.StandardCharsets.UTF_8), TTL_SECONDS);
            var post = service.preparePost(notification, nl.martijndwars.webpush.Encoding.AES128GCM);
            int status;
            var response = http.execute(post);
            try {
                status = response.getStatusLine().getStatusCode();
            } finally {
                org.apache.http.util.EntityUtils.consumeQuietly(response.getEntity());
            }
            if (status == 404 || status == 410) return Result.GONE;
            if (status >= 200 && status < 300) return Result.OK;
            log.warn("Serviço de push respondeu HTTP {}", status);
            return Result.FAILED;
        } catch (Exception e) {
            // Sem a mensagem da exceção: ela pode conter o endpoint.
            log.warn("Falha ao enviar push ({})", e.getClass().getSimpleName());
            return Result.FAILED;
        }
    }
}
