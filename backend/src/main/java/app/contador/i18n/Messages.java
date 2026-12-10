package app.contador.i18n;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.ConcurrentHashMap;

/**
 * RN030: textos do backend (e-mails e push) por idioma, em bundles UTF-8 {@code i18n/messages_<codigo>.properties}.
 * Idioma desconhecido ou chave ausente no idioma cai em {@code en}. Parâmetros: {0}, {1}...
 */
public final class Messages {
    public static final String PT_BR = "pt-BR";
    public static final String EN = "en";
    public static final List<String> SUPPORTED = List.of(PT_BR, EN, "nl");

    private static final Map<String, Properties> BUNDLES = new ConcurrentHashMap<>();

    private Messages() {}

    public static boolean isSupported(String lang) {
        return lang != null && SUPPORTED.contains(lang);
    }

    /** Idioma válido ou {@code en}. */
    public static String resolve(String lang) {
        return isSupported(lang) ? lang : EN;
    }

    public static String get(String lang, String key, Object... args) {
        String text = bundle(resolve(lang)).getProperty(key);
        if (text == null) text = bundle(EN).getProperty(key);
        if (text == null) throw new IllegalArgumentException("Mensagem ausente: " + key);
        for (int i = 0; i < args.length; i++) text = text.replace("{" + i + "}", String.valueOf(args[i]));
        return text;
    }

    private static Properties bundle(String lang) {
        return BUNDLES.computeIfAbsent(lang, l -> {
            Properties p = new Properties();
            try (InputStream in = Messages.class.getResourceAsStream("/i18n/messages_" + l + ".properties")) {
                if (in == null) throw new IllegalStateException("Bundle ausente: " + l);
                p.load(new InputStreamReader(in, StandardCharsets.UTF_8));
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
            return p;
        });
    }
}
