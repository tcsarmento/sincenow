package app.contador;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.contador.support.IntegrationTest;
import org.junit.jupiter.api.Test;

/** Hospedagem de um serviço só: o backend entrega o site (PWA) e a API na mesma origem. */
class SiteTest extends IntegrationTest {

    @Test
    void a_raiz_e_as_rotas_do_app_caem_no_index() throws Exception {
        // A raiz é tratada como página inicial: o Spring faz forward para index.html (o MockMvc não o segue).
        mvc.perform(get("/")).andExpect(status().isOk()).andExpect(forwardedUrl("index.html"));
        for (String path : new String[] {"/index.html", "/verify-email", "/reset-password"}) {
            mvc.perform(get(path))
                    .andExpect(status().isOk())
                    .andExpect(content().string(org.hamcrest.Matchers.containsString("<title>teste</title>")))
                    .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-cache")));
        }
    }

    @Test
    void o_site_tem_csp_de_site_e_a_api_tem_csp_fechada() throws Exception {
        mvc.perform(get("/"))
                .andExpect(header().string("Content-Security-Policy", org.hamcrest.Matchers.containsString("script-src 'self'")));
        mvc.perform(get("/api/v1/users/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"));
    }

    @Test
    void arquivos_com_hash_tem_cache_longo_e_o_service_worker_revalida() throws Exception {
        mvc.perform(get("/assets/app-abc.js"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("immutable")));
        mvc.perform(get("/sw.js"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-cache")));
    }

    @Test
    void o_manifesto_sai_com_o_tipo_certo() throws Exception {
        mvc.perform(get("/manifest.webmanifest"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "application/manifest+json"));
    }

    @Test
    void arquivo_inexistente_nao_vira_index_e_a_api_continua_exigindo_login() throws Exception {
        mvc.perform(get("/assets/nao-existe.js")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/counters")).andExpect(status().isUnauthorized());
        mvc.perform(get("/actuator/info")).andExpect(status().isNotFound());
    }
}
