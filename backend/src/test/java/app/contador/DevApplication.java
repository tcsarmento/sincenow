package app.contador;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.nio.file.Path;
import javax.sql.DataSource;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

/**
 * Backend local sem Docker: sobe um PostgreSQL embutido com dados em `.dev-data/` (persistem entre execuções).
 * Rode com: mvn spring-boot:test-run
 */
public class DevApplication {
    public static void main(String[] args) {
        System.setProperty("spring.profiles.active", "dev");
        SpringApplication.from(ContadorApplication::main).with(DevDatabase.class).run(args);
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class DevDatabase {
        @Bean(destroyMethod = "close")
        EmbeddedPostgres embeddedPostgres() throws IOException {
            return EmbeddedPostgres.builder()
                    // Variáveis permitem uma instância isolada (ex.: testes de ponta a ponta do frontend).
                    .setDataDirectory(Path.of(System.getenv().getOrDefault("DEV_DATA_DIR", ".dev-data/pg")))
                    .setCleanDataDirectory(false)
                    .setPort(Integer.parseInt(System.getenv().getOrDefault("DEV_PG_PORT", "54329")))
                    .start();
        }

        @Bean
        DataSource dataSource(EmbeddedPostgres pg) {
            return pg.getPostgresDatabase();
        }
    }
}
