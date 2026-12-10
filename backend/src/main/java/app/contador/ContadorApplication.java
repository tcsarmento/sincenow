package app.contador;

import app.contador.config.AppProperties;
import app.contador.push.PushProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties({AppProperties.class, PushProperties.class})
@org.springframework.scheduling.annotation.EnableScheduling
public class ContadorApplication {
    public static void main(String[] args) {
        SpringApplication.run(ContadorApplication.class, args);
    }
}
