package app.contador;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.Security;
import java.util.Base64;
import nl.martijndwars.webpush.Encoding;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import org.apache.http.util.EntityUtils;
import org.bouncycastle.jce.ECNamedCurveTable;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.junit.jupiter.api.Test;

/** Garante que web-push 5.1.2 funciona com bcprov-jdk18on (a jdk15on foi excluída). Sem rede, chaves geradas na hora. */
class WebPushCryptoTest {
    private static byte[] uncompressed(KeyPair kp) {
        return ((org.bouncycastle.jce.interfaces.ECPublicKey) kp.getPublic()).getQ().getEncoded(false);
    }

    @Test
    void cifra_aes128gcm_e_assina_jwt_vapid_com_bcprov_jdk18on() throws Exception {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) Security.addProvider(new BouncyCastleProvider());
        KeyPairGenerator g = KeyPairGenerator.getInstance("ECDH", BouncyCastleProvider.PROVIDER_NAME);
        g.initialize(ECNamedCurveTable.getParameterSpec("prime256v1"), new SecureRandom());
        KeyPair vapid = g.generateKeyPair();
        KeyPair browser = g.generateKeyPair();
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        byte[] authSecret = new byte[16];
        new SecureRandom().nextBytes(authSecret);

        PushService service = new PushService(b64.encodeToString(uncompressed(vapid)),
                b64.encodeToString(((org.bouncycastle.jce.interfaces.ECPrivateKey) vapid.getPrivate()).getD().toByteArray()),
                "mailto:test@localhost");
        var n = new Notification("https://fcm.googleapis.com/wpush/v2/abc", b64.encodeToString(uncompressed(browser)),
                b64.encodeToString(authSecret), "{\"t\":\"oi\"}".getBytes(StandardCharsets.UTF_8), 60);
        var post = service.preparePost(n, Encoding.AES128GCM);

        byte[] body = EntityUtils.toByteArray(post.getEntity());
        assertThat(body.length).isGreaterThan(86); // cabeçalho aes128gcm (salt+rs+idlen+key) + dados cifrados
        assertThat(post.getFirstHeader("Content-Encoding").getValue()).isEqualTo("aes128gcm");
        String auth = post.getFirstHeader("Authorization").getValue();
        assertThat(auth).startsWith("vapid t=").contains(", k=");
        String jwt = auth.substring("vapid t=".length(), auth.indexOf(','));
        assertThat(jwt.split("\\.")).hasSize(3);
    }
}
