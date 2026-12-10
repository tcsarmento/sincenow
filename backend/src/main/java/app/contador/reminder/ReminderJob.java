package app.contador.reminder;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Gatilho periódico do envio de lembretes (RN028); desativável com app.push.scheduler-enabled=false. */
@Component
@ConditionalOnProperty(name = "app.push.scheduler-enabled", havingValue = "true", matchIfMissing = true)
public class ReminderJob {
    private static final Logger log = LoggerFactory.getLogger(ReminderJob.class);

    private final ReminderDispatcher dispatcher;

    public ReminderJob(ReminderDispatcher dispatcher) {
        this.dispatcher = dispatcher;
    }

    @Scheduled(fixedDelayString = "${app.push.scheduler-interval:PT1M}", initialDelayString = "PT10S")
    public void run() {
        try {
            dispatcher.runOnce();
        } catch (RuntimeException e) {
            log.error("Falha na execução do job de lembretes ({})", e.getClass().getSimpleName());
        }
    }
}
