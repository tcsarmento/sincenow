package app.contador.push;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Só desenvolvimento (app.push.mode=log): não envia nada e não registra endpoint nem conteúdo. */
@Component
@ConditionalOnProperty(name = "app.push.mode", havingValue = "log")
public class LoggingPushSender implements PushSender {
    private static final Logger log = LoggerFactory.getLogger(LoggingPushSender.class);

    @Override
    public Result send(Target target, String payloadJson) {
        log.info("[DEV PUSH] notificação simulada ({} bytes)", payloadJson.length());
        return Result.OK;
    }
}
