package app.contador;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.contador.support.ApiClient;
import app.contador.support.IntegrationTest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** RN029: TST-081, TST-084, TST-085. */
class HolidayApiTest extends IntegrationTest {
    private static final String KEY = "2026-12-25:NATAL";

    private Map<String, Object> holiday(UUID id, String key) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id.toString());
        m.put("name", "Natal");
        m.put("type", "TARGET");
        m.put("startDate", "2026-12-10");
        m.put("targetDate", "2026-12-25");
        m.put("timezoneId", "America/Sao_Paulo");
        m.put("source", "HOLIDAY");
        m.put("holidayKey", key);
        return m;
    }

    @Test
    void cria_feriado_idempotente_e_devolve_campos() throws Exception {
        ApiClient c = verifiedUser();
        UUID id = UUID.randomUUID();
        c.post("/api/v1/counters", holiday(id, KEY)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.source").value("HOLIDAY")).andExpect(jsonPath("$.holidayKey").value(KEY));
        c.post("/api/v1/counters", holiday(id, KEY)).andExpect(status().isOk());
        c.get("/api/v1/counters").andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].holidayKey").value(KEY));
        c.get("/api/v1/users/me/export").andExpect(jsonPath("$.counters[0].counter.source").value("HOLIDAY"))
                .andExpect(jsonPath("$.user.holidaysEnabled").value(false));
    }

    @Test
    void TST_081_mesmo_holidayKey_com_id_diferente_nao_duplica() throws Exception {
        ApiClient c = verifiedUser();
        UUID first = UUID.randomUUID();
        c.post("/api/v1/counters", holiday(first, KEY)).andExpect(status().isCreated());
        c.post("/api/v1/counters", holiday(UUID.randomUUID(), KEY)).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(first.toString()));
        c.get("/api/v1/counters").andExpect(jsonPath("$.length()").value(1));
        // outro usuário pode ter a mesma chave
        verifiedUser().post("/api/v1/counters", holiday(UUID.randomUUID(), KEY)).andExpect(status().isCreated());
    }

    @Test
    void valida_source_e_holidayKey() throws Exception {
        ApiClient c = verifiedUser();
        Map<String, Object> m = holiday(UUID.randomUUID(), "natal");
        c.post("/api/v1/counters", m).andExpect(status().isBadRequest());
        m = holiday(UUID.randomUUID(), "2026-13-45:NATAL");
        c.post("/api/v1/counters", m).andExpect(status().isBadRequest());
        m = holiday(UUID.randomUUID(), null);
        c.post("/api/v1/counters", m).andExpect(status().isBadRequest());
        m = holiday(UUID.randomUUID(), KEY);
        m.put("type", "CONTINUOUS");
        c.post("/api/v1/counters", m).andExpect(status().isBadRequest());
        m = holiday(UUID.randomUUID(), KEY);
        m.put("source", "USER");
        c.post("/api/v1/counters", m).andExpect(status().isBadRequest());
        m = holiday(UUID.randomUUID(), KEY);
        m.put("source", "OUTRO");
        c.post("/api/v1/counters", m).andExpect(status().isBadRequest());
    }

    @Test
    void patch_users_me_preferencias_de_feriados() throws Exception {
        ApiClient c = verifiedUser();
        c.get("/api/v1/users/me").andExpect(jsonPath("$.holidaysEnabled").value(false))
                .andExpect(jsonPath("$.holidaysDismissed.length()").value(0));
        c.patch("/api/v1/users/me", Map.of("holidaysEnabled", true, "holidaysDismissed", List.of(KEY)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.holidaysEnabled").value(true))
                .andExpect(jsonPath("$.holidaysDismissed[0]").value(KEY));
        // campos opcionais: só um não mexe nos outros
        c.patch("/api/v1/users/me", Map.of("genericPushText", true)).andExpect(status().isOk());
        c.get("/api/v1/users/me").andExpect(jsonPath("$.holidaysEnabled").value(true))
                .andExpect(jsonPath("$.holidaysDismissed[0]").value(KEY))
                .andExpect(jsonPath("$.genericPushText").value(true));
        c.patch("/api/v1/users/me", Map.of("holidaysDismissed", List.of())).andExpect(status().isOk())
                .andExpect(jsonPath("$.holidaysDismissed.length()").value(0))
                .andExpect(jsonPath("$.holidaysEnabled").value(true));
    }

    @Test
    void TST_084_patch_users_me_tipos_invalidos() throws Exception {
        ApiClient c = verifiedUser();
        c.patch("/api/v1/users/me", Map.of("holidaysEnabled", "sim")).andExpect(status().isBadRequest());
        c.patch("/api/v1/users/me", Map.of("holidaysDismissed", "x")).andExpect(status().isBadRequest());
        c.patch("/api/v1/users/me", Map.of("holidaysDismissed", List.of(1))).andExpect(status().isBadRequest());
        c.patch("/api/v1/users/me", Map.of("holidaysDismissed", List.of("lixo"))).andExpect(status().isBadRequest());
        List<String> many = java.util.stream.IntStream.range(0, 21).mapToObj(i -> "2026-12-25:S" + i).toList();
        c.patch("/api/v1/users/me", Map.of("holidaysDismissed", many)).andExpect(status().isBadRequest());
        c.patch("/api/v1/users/me", Map.of("genericPushText", "talvez")).andExpect(status().isBadRequest());
    }

    @Test
    void TST_085_excluir_conta_apaga_contadores_de_feriado() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        UUID id = UUID.randomUUID();
        c.post("/api/v1/counters", holiday(id, KEY)).andExpect(status().isCreated());
        c.patch("/api/v1/users/me", Map.of("holidaysEnabled", true)).andExpect(status().isOk());
        c.delete("/api/v1/users/me").andExpect(status().isNoContent());
        assertThat(jdbc.sql("SELECT count(*) FROM counters WHERE id = :c").param("c", id).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM users WHERE email = :e").param("e", email).query(Integer.class).single()).isZero();
    }
}
