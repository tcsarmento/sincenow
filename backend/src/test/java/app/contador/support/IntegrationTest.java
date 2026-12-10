package app.contador.support;

import app.contador.common.RateLimiter;
import app.contador.support.TestInfra.CapturingMailSender;
import app.contador.support.TestInfra.MutableClock;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestInfra.class)
public abstract class IntegrationTest {
    public static final String PASSWORD = "uma-senha-bem-longa-123";
    private static final AtomicInteger IPS = new AtomicInteger();

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper mapper;
    @Autowired protected MutableClock clock;
    @Autowired protected CapturingMailSender mail;
    @Autowired protected RateLimiter limiter;
    @Autowired protected JdbcClient jdbc;

    @BeforeEach
    void resetState() {
        clock.set(TestInfra.DEFAULT_NOW);
        limiter.reset();
    }

    /** Cada cliente tem seu IP, para os limites por IP não interferirem entre testes. */
    protected ApiClient client() {
        int n = IPS.incrementAndGet();
        return new ApiClient(mvc, mapper, "10.%d.%d.%d".formatted(n / 65536 % 256, n / 256 % 256, n % 256));
    }

    protected String newEmail() {
        return "user-" + UUID.randomUUID() + "@example.com";
    }

    /** Cadastra e confirma o e-mail; devolve o cliente já autenticado. */
    protected ApiClient verifiedUser(String email) throws Exception {
        ApiClient c = client();
        c.post("/api/v1/auth/register", Map.of("email", email, "password", PASSWORD, "language", "pt-BR")).andExpect(status().isCreated());
        c.post("/api/v1/auth/verify-email", Map.of("token", mail.last("VERIFICATION", email).token())).andExpect(status().isNoContent());
        return c;
    }

    protected ApiClient verifiedUser() throws Exception {
        return verifiedUser(newEmail());
    }
}
