package app.contador;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.contador.support.IntegrationTest;
import org.junit.jupiter.api.Test;

/** Site e API em origens diferentes (ex.: app.dominio e api.dominio) dependem do CORS com cookies. */
class CorsTest extends IntegrationTest {
    private static final String ALLOWED = "http://localhost:5173";

    @Test
    void preflight_da_origem_permitida_libera_cookies_e_os_cabecalhos_do_app() throws Exception {
        mvc.perform(options("/api/v1/sync/events")
                        .header("Origin", ALLOWED)
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type,x-requested-with,idempotency-key"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
    }

    @Test
    void metodos_usados_pelo_app_sao_aceitos() throws Exception {
        for (String method : new String[] {"PATCH", "DELETE"}) {
            mvc.perform(options("/api/v1/counters/x")
                            .header("Origin", ALLOWED)
                            .header("Access-Control-Request-Method", method))
                    .andExpect(status().isOk());
        }
    }

    @Test
    void requisicao_comum_da_origem_permitida_recebe_os_cabecalhos() throws Exception {
        client().get("/api/v1/users/me"); // aquece o contexto
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/users/me").header("Origin", ALLOWED))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Access-Control-Allow-Origin", ALLOWED))
                .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
    }

    @Test
    void origem_desconhecida_e_recusada() throws Exception {
        mvc.perform(options("/api/v1/sync/events")
                        .header("Origin", "https://malicioso.example")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }
}
