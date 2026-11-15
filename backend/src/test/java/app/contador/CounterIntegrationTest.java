package app.contador;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.contador.support.ApiClient;
import app.contador.support.IntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CounterIntegrationTest extends IntegrationTest {
    private static final String SP = "America/Sao_Paulo";

    private Map<String, Object> body(UUID id, String type, String start, String tz) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id.toString());
        m.put("name", "Dias sem brigar");
        m.put("type", type);
        m.put("startDate", start);
        m.put("timezoneId", tz);
        return m;
    }

    private JsonNode create(ApiClient c, String type, String start) throws Exception {
        return c.json(c.post("/api/v1/counters", body(UUID.randomUUID(), type, start, SP)).andExpect(status().isCreated()));
    }

    private void reset(ApiClient c, String id, UUID key) throws Exception {
        c.send("POST", "/api/v1/counters/" + id + "/reset", null, Map.of("Idempotency-Key", key.toString())).andExpect(status().isOk());
    }

    private int events(String counterId) {
        return jdbc.sql("SELECT count(*) FROM counter_events WHERE counter_id = :id").param("id", UUID.fromString(counterId))
                .query(Integer.class).single();
    }

    // ---------- criação ----------

    @Test
    void criar_e_idempotente_e_calcula_os_dias() throws Exception {
        ApiClient c = verifiedUser();
        UUID id = UUID.randomUUID();
        var first = c.json(c.post("/api/v1/counters", body(id, "CONTINUOUS", "2025-01-01", SP)).andExpect(status().isCreated()));
        assertThat(first.get("currentDays").asLong()).isEqualTo(683);
        assertThat(first.get("version").asLong()).isZero();
        c.post("/api/v1/counters", body(id, "CONTINUOUS", "2025-01-01", SP)).andExpect(status().isOk());
        c.get("/api/v1/counters").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void criar_valida_os_campos() throws Exception {
        ApiClient c = verifiedUser();
        c.post("/api/v1/counters", body(UUID.randomUUID(), "RESETTABLE", "2026-11-16", SP))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("START_DATE_FUTURE"));
        c.post("/api/v1/counters", body(UUID.randomUUID(), "RESETTABLE", "2026-01-01", "+03:00"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("INVALID_TIMEZONE"));
        c.post("/api/v1/counters", body(UUID.randomUUID(), "TARGET", "2026-01-01", SP))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("TARGET_REQUIRED"));
        Map<String, Object> noName = body(UUID.randomUUID(), "CONTINUOUS", "2026-01-01", SP);
        noName.put("name", " ");
        c.post("/api/v1/counters", noName).andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("NAME_REQUIRED"));
        // data inicial futura é aceita em TARGET
        Map<String, Object> target = body(UUID.randomUUID(), "TARGET", "2027-01-01", SP);
        target.put("targetDate", "2027-06-01");
        c.post("/api/v1/counters", target).andExpect(status().isCreated());
    }

    @Test
    void TST_025_data_futura_depende_do_fuso_do_contador() throws Exception {
        ApiClient c = verifiedUser();
        clock.set(Instant.parse("2026-11-15T20:00:00Z")); // 15/11 em SP, 16/11 em Auckland
        c.post("/api/v1/auth/refresh", null).andExpect(status().isOk()); // o access token de 15 min já expirou
        c.post("/api/v1/counters", body(UUID.randomUUID(), "CONTINUOUS", "2026-11-16", SP)).andExpect(status().isBadRequest());
        c.post("/api/v1/counters", body(UUID.randomUUID(), "CONTINUOUS", "2026-11-16", "Pacific/Auckland")).andExpect(status().isCreated());
    }

    @Test
    void id_de_outro_usuario_nao_e_reutilizavel() throws Exception {
        ApiClient a = verifiedUser();
        ApiClient b = verifiedUser();
        UUID id = UUID.randomUUID();
        a.post("/api/v1/counters", body(id, "CONTINUOUS", "2026-01-01", SP)).andExpect(status().isCreated());
        b.post("/api/v1/counters", body(id, "CONTINUOUS", "2026-01-01", SP)).andExpect(status().isConflict());
    }

    // ---------- data inicial ----------

    @Test
    void TST_001_alterar_data_inicial_recalcula_audita_e_versiona() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "CONTINUOUS", "2025-01-01").get("id").asText();

        var res = c.json(c.patch("/api/v1/counters/" + id + "/start-date", Map.of("startDate", "2025-03-01", "expectedVersion", 0))
                .andExpect(status().isOk()));
        assertThat(res.get("currentDays").asLong()).isEqualTo(624);
        assertThat(res.get("version").asLong()).isEqualTo(1);
        assertThat(events(id)).isZero(); // não cria RESET

        var audit = c.json(c.get("/api/v1/counters/" + id + "/audit").andExpect(status().isOk()));
        assertThat(audit).hasSize(1);
        assertThat(audit.get(0).get("action").asText()).isEqualTo("START_DATE_CHANGED");
        assertThat(audit.get(0).get("oldValue").asText()).contains("2025-01-01");
        assertThat(audit.get(0).get("newValue").asText()).contains("2025-03-01").contains("ONLINE");
    }

    @Test
    void TST_003_alterar_data_inicial_apos_reset_preserva_a_contagem() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        clock.set(Instant.parse("2026-11-01T15:00:00Z"));
        reset(c, id, UUID.randomUUID());
        clock.set(TST_NOW());
        c.patch("/api/v1/counters/" + id + "/start-date", Map.of("startDate", "2026-01-01", "expectedVersion", 0)).andExpect(status().isOk());
        c.get("/api/v1/counters/" + id).andExpect(jsonPath("$.currentDays").value(14));
    }

    private static Instant TST_NOW() { return app.contador.support.TestInfra.DEFAULT_NOW; }

    @Test
    void TST_004_data_inicial_futura_e_rejeitada() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        c.patch("/api/v1/counters/" + id + "/start-date", Map.of("startDate", "2026-12-01", "expectedVersion", 0))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("START_DATE_FUTURE"));
        c.get("/api/v1/counters/" + id).andExpect(jsonPath("$.startDate").value("2026-10-01")).andExpect(jsonPath("$.version").value(0));
    }

    @Test
    void TST_022_versao_desatualizada_gera_conflito_com_o_estado_atual() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "CONTINUOUS", "2025-01-01").get("id").asText();
        c.patch("/api/v1/counters/" + id + "/start-date", Map.of("startDate", "2025-02-01", "expectedVersion", 0)).andExpect(status().isOk());
        c.patch("/api/v1/counters/" + id + "/start-date", Map.of("startDate", "2025-03-01", "expectedVersion", 0))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERSION_CONFLICT"))
                .andExpect(jsonPath("$.details.startDate").value("2025-02-01"))
                .andExpect(jsonPath("$.details.version").value(1));
    }

    @Test
    void TARGET_alterar_data_inicial_nao_muda_a_data_alvo() throws Exception {
        ApiClient c = verifiedUser();
        Map<String, Object> target = body(UUID.randomUUID(), "TARGET", "2026-01-01", SP);
        target.put("targetDate", "2026-12-25");
        String id = c.json(c.post("/api/v1/counters", target).andExpect(status().isCreated())).get("id").asText();
        c.patch("/api/v1/counters/" + id + "/start-date", Map.of("startDate", "2026-06-01", "expectedVersion", 0)).andExpect(status().isOk());
        c.get("/api/v1/counters/" + id).andExpect(jsonPath("$.targetDate").value("2026-12-25")).andExpect(jsonPath("$.currentDays").value(40))
                .andExpect(jsonPath("$.resultKind").value("REMAINING"));
    }

    @Test
    void editar_campos_comuns_respeita_a_versao_e_nao_muda_fuso_nem_tipo() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        c.patch("/api/v1/counters/" + id, Map.of("expectedVersion", 0, "name", "Novo nome", "favorite", true, "timezoneId", "Asia/Tokyo", "type", "CONTINUOUS"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Novo nome")).andExpect(jsonPath("$.favorite").value(true))
                .andExpect(jsonPath("$.timezoneId").value(SP)).andExpect(jsonPath("$.type").value("RESETTABLE"))
                .andExpect(jsonPath("$.version").value(1));
        c.patch("/api/v1/counters/" + id, Map.of("expectedVersion", 0, "name", "Outro")).andExpect(status().isConflict());
    }

    // ---------- reset ----------

    @Test
    void TST_005_006_reset_usa_o_instante_do_servidor_e_ignora_data_do_cliente() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        c.get("/api/v1/counters/" + id).andExpect(jsonPath("$.currentDays").value(45));

        c.send("POST", "/api/v1/counters/" + id + "/reset", Map.of("eventDate", "2020-01-01T00:00:00Z"),
                Map.of("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.eventType").value("RESET")).andExpect(jsonPath("$.currentDays").value(0));

        var ev = c.json(c.get("/api/v1/counters/" + id + "/events"));
        assertThat(ev).hasSize(1);
        assertThat(ev.get(0).get("eventDate").asText()).isEqualTo("2026-11-15T12:00:00Z");
        assertThat(ev.get(0).get("origin").asText()).isEqualTo("SERVER");
        c.get("/api/v1/counters/" + id).andExpect(jsonPath("$.currentDays").value(0));
    }

    @Test
    void TST_021_repetir_a_requisicao_nao_duplica_o_evento() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        UUID key = UUID.randomUUID();
        reset(c, id, key);
        reset(c, id, key);
        reset(c, id, key);
        assertThat(events(id)).isEqualTo(1);
    }

    @Test
    void reset_exige_chave_valida_e_contador_reiniciavel() throws Exception {
        ApiClient c = verifiedUser();
        String resettable = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        String continuous = create(c, "CONTINUOUS", "2026-10-01").get("id").asText();

        c.send("POST", "/api/v1/counters/" + resettable + "/reset", null, Map.of()).andExpect(status().isBadRequest());
        c.send("POST", "/api/v1/counters/" + resettable + "/reset", null, Map.of("Idempotency-Key", "nao-e-uuid"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("INVALID_IDEMPOTENCY_KEY"));
        c.send("POST", "/api/v1/counters/" + continuous + "/reset", null, Map.of("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codes[0]").value("RESET_NOT_ALLOWED"));
    }

    @Test
    void chave_de_idempotencia_de_outro_contador_e_recusada() throws Exception {
        ApiClient c = verifiedUser();
        String a = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        String b = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        UUID key = UUID.randomUUID();
        reset(c, a, key);
        c.send("POST", "/api/v1/counters/" + b + "/reset", null, Map.of("Idempotency-Key", key.toString())).andExpect(status().isConflict());
    }

    // ---------- autorização ----------

    @Test
    void TST_028_recurso_de_outro_usuario_responde_404_em_todos_os_endpoints() throws Exception {
        ApiClient a = verifiedUser();
        ApiClient b = verifiedUser();
        String id = create(a, "RESETTABLE", "2026-10-01").get("id").asText();
        String url = "/api/v1/counters/" + id;

        b.get(url).andExpect(status().isNotFound());
        b.get(url + "/events").andExpect(status().isNotFound());
        b.get(url + "/audit").andExpect(status().isNotFound());
        b.patch(url, Map.of("expectedVersion", 0, "name", "x")).andExpect(status().isNotFound());
        b.patch(url + "/start-date", Map.of("startDate", "2026-01-01", "expectedVersion", 0)).andExpect(status().isNotFound());
        b.send("POST", url + "/reset", null, Map.of("Idempotency-Key", UUID.randomUUID().toString())).andExpect(status().isNotFound());
        b.delete(url).andExpect(status().isNotFound());
        b.get("/api/v1/counters").andExpect(jsonPath("$.length()").value(0));

        // intacto para o dono
        a.get(url).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(0));
        assertThat(events(id)).isZero();
    }

    // ---------- sincronização ----------

    private Map<String, Object> syncEvent(UUID eventId, String counterId, Instant at) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("eventId", eventId.toString());
        m.put("counterId", counterId);
        m.put("clientEventAt", at.toString());
        m.put("timezoneId", SP);
        return m;
    }

    private JsonNode sync(ApiClient c, List<Map<String, Object>> events, List<Map<String, Object>> changes) throws Exception {
        return c.json(c.post("/api/v1/sync/events", Map.of("events", events, "startDateChanges", changes)).andExpect(status().isOk()));
    }

    @Test
    void TST_020_037_reset_offline_sincronizado_dias_depois_e_aceito_como_offline() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        clock.set(Instant.parse("2026-11-18T12:00:00Z")); // três dias depois do reset feito offline
        c.post("/api/v1/auth/refresh", null).andExpect(status().isOk()); // o app renova a sessão ao voltar online
        UUID eventId = UUID.randomUUID();
        var res = sync(c, List.of(syncEvent(eventId, id, Instant.parse("2026-11-15T13:00:00Z"))), List.of());
        assertThat(res.get("events").get(0).get("status").asText()).isEqualTo("ACCEPTED");

        var ev = c.json(c.get("/api/v1/counters/" + id + "/events"));
        assertThat(ev.get(0).get("origin").asText()).isEqualTo("OFFLINE");
        assertThat(ev.get(0).get("eventDate").asText()).isEqualTo("2026-11-15T13:00:00Z");
        c.get("/api/v1/counters/" + id).andExpect(jsonPath("$.currentDays").value(3));

        // repetir o lote não duplica
        var again = sync(c, List.of(syncEvent(eventId, id, Instant.parse("2026-11-15T13:00:00Z"))), List.of());
        assertThat(again.get("events").get(0).get("status").asText()).isEqualTo("DUPLICATE");
        assertThat(events(id)).isEqualTo(1);
    }

    @Test
    void sync_rejeita_evento_invalido_sem_derrubar_o_lote() throws Exception {
        ApiClient c = verifiedUser();
        String resettable = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        String continuous = create(c, "CONTINUOUS", "2026-10-01").get("id").asText();
        UUID ok = UUID.randomUUID(), future = UUID.randomUUID(), early = UUID.randomUUID(), wrongType = UUID.randomUUID(),
                unknown = UUID.randomUUID(), tz = UUID.randomUUID();
        Map<String, Object> wrongTz = syncEvent(tz, resettable, Instant.parse("2026-11-10T10:00:00Z"));
        wrongTz.put("timezoneId", "Asia/Tokyo");

        var res = sync(c, List.of(
                syncEvent(ok, resettable, Instant.parse("2026-11-10T10:00:00Z")),
                syncEvent(future, resettable, Instant.parse("2026-11-16T12:00:00Z")),
                syncEvent(early, resettable, Instant.parse("2026-09-01T12:00:00Z")),
                syncEvent(wrongType, continuous, Instant.parse("2026-11-10T10:00:00Z")),
                syncEvent(unknown, UUID.randomUUID().toString(), Instant.parse("2026-11-10T10:00:00Z")),
                wrongTz), List.of());

        JsonNode r = res.get("events");
        assertThat(r.get(0).get("status").asText()).isEqualTo("ACCEPTED");
        assertThat(r.get(1).get("reasons").get(0).asText()).isEqualTo("FUTURE_EVENT");
        assertThat(r.get(2).get("reasons").get(0).asText()).isEqualTo("BEFORE_START_DATE");
        assertThat(r.get(3).get("reasons").get(0).asText()).isEqualTo("RESET_NOT_ALLOWED");
        assertThat(r.get(4).get("reasons").get(0).asText()).isEqualTo("COUNTER_NOT_FOUND");
        assertThat(r.get(5).get("reasons").get(0).asText()).isEqualTo("TIMEZONE_MISMATCH");
        assertThat(events(resettable)).isEqualTo(1);
    }

    @Test
    void sync_aceita_pequena_folga_de_relogio_e_rejeita_evento_anterior_ao_ultimo_reset() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        var res = sync(c, List.of(
                syncEvent(UUID.randomUUID(), id, Instant.parse("2026-11-15T12:04:00Z")), // 4 min à frente: dentro da tolerância
                syncEvent(UUID.randomUUID(), id, Instant.parse("2026-11-14T12:00:00Z"))), List.of()); // anterior ao primeiro
        // processados em ordem cronológica: o de 14/11 entra primeiro e o outro depois
        assertThat(res.get("events").get(0).get("status").asText()).isEqualTo("ACCEPTED");
        assertThat(res.get("events").get(1).get("status").asText()).isEqualTo("ACCEPTED");

        var late = sync(c, List.of(syncEvent(UUID.randomUUID(), id, Instant.parse("2026-11-13T12:00:00Z"))), List.of());
        assertThat(late.get("events").get(0).get("reasons").get(0).asText()).isEqualTo("BEFORE_LAST_RESET");
    }

    @Test
    void sync_de_contador_de_outro_usuario_e_rejeitado() throws Exception {
        ApiClient a = verifiedUser();
        ApiClient b = verifiedUser();
        String id = create(a, "RESETTABLE", "2026-10-01").get("id").asText();
        var res = sync(b, List.of(syncEvent(UUID.randomUUID(), id, Instant.parse("2026-11-10T10:00:00Z"))),
                List.of(Map.of("counterId", id, "newStartDate", "2026-01-01", "expectedVersion", 0)));
        assertThat(res.get("events").get(0).get("reasons").get(0).asText()).isEqualTo("COUNTER_NOT_FOUND");
        assertThat(res.get("startDateChanges").get(0).get("reasons").get(0).asText()).isEqualTo("COUNTER_NOT_FOUND");
        assertThat(events(id)).isZero();
    }

    @Test
    void sync_de_mudanca_de_data_audita_como_offline_e_detecta_conflito() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "CONTINUOUS", "2025-01-01").get("id").asText();
        Instant changedAt = Instant.parse("2026-11-14T09:00:00Z");

        var ok = sync(c, List.of(), List.of(Map.of("counterId", id, "newStartDate", "2025-03-01", "clientChangedAt", changedAt.toString(), "expectedVersion", 0)));
        assertThat(ok.get("startDateChanges").get(0).get("status").asText()).isEqualTo("ACCEPTED");
        var audit = c.json(c.get("/api/v1/counters/" + id + "/audit"));
        assertThat(audit.get(0).get("newValue").asText()).contains("OFFLINE").contains("2026-11-14T09:00:00Z");

        var conflict = sync(c, List.of(), List.of(Map.of("counterId", id, "newStartDate", "2025-04-01", "expectedVersion", 0)));
        JsonNode r = conflict.get("startDateChanges").get(0);
        assertThat(r.get("status").asText()).isEqualTo("CONFLICT");
        assertThat(r.get("current").get("startDate").asText()).isEqualTo("2025-03-01");

        var future = sync(c, List.of(), List.of(Map.of("counterId", id, "newStartDate", "2030-01-01", "expectedVersion", 1)));
        assertThat(future.get("startDateChanges").get(0).get("status").asText()).isEqualTo("REJECTED");
    }

    @Test
    void sync_limita_o_numero_de_operacoes_por_lote() throws Exception {
        ApiClient c = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        List<Map<String, Object>> many = new java.util.ArrayList<>();
        for (int i = 0; i < 201; i++) many.add(syncEvent(UUID.randomUUID(), id, Instant.parse("2026-11-10T10:00:00Z").plusSeconds(i)));
        c.post("/api/v1/sync/events", Map.of("events", many)).andExpect(status().isPayloadTooLarge());
    }

    @Test
    void sync_tem_limite_de_requisicoes_por_minuto() throws Exception {
        ApiClient c = verifiedUser();
        for (int i = 0; i < 60; i++) c.post("/api/v1/sync/events", Map.of()).andExpect(status().isOk());
        c.post("/api/v1/sync/events", Map.of()).andExpect(status().isTooManyRequests());
    }

    // ---------- conta ----------

    @Test
    void TST_034_exportacao_traz_so_os_dados_do_proprio_usuario() throws Exception {
        ApiClient a = verifiedUser();
        ApiClient b = verifiedUser();
        String id = create(a, "RESETTABLE", "2026-10-01").get("id").asText();
        reset(a, id, UUID.randomUUID());
        create(b, "CONTINUOUS", "2026-01-01");

        var export = a.json(a.get("/api/v1/users/me/export").andExpect(status().isOk()));
        assertThat(export.get("counters")).hasSize(1);
        assertThat(export.get("counters").get(0).get("counter").get("id").asText()).isEqualTo(id);
        assertThat(export.get("counters").get(0).get("events")).hasSize(1);
        assertThat(export.get("user").has("passwordHash")).isFalse();
    }

    @Test
    void TST_015_excluir_conta_apaga_tudo_no_servidor_e_encerra_a_sessao() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        ApiClient other = verifiedUser();
        String id = create(c, "RESETTABLE", "2026-10-01").get("id").asText();
        reset(c, id, UUID.randomUUID());
        c.patch("/api/v1/counters/" + id + "/start-date", Map.of("startDate", "2026-09-01", "expectedVersion", 0)).andExpect(status().isOk());
        create(other, "CONTINUOUS", "2026-01-01");
        String refresh = c.cookie("refresh_token");

        c.delete("/api/v1/users/me").andExpect(status().isNoContent());

        assertThat(c.hasCookie("access_token")).isFalse();
        UUID counterId = UUID.fromString(id);
        assertThat(jdbc.sql("SELECT count(*) FROM users WHERE email = :e").param("e", email).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM counters WHERE id = :id").param("id", counterId).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM counter_events WHERE counter_id = :id").param("id", counterId).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM counter_audit_events WHERE counter_id = :id").param("id", counterId).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM refresh_tokens r JOIN users u ON u.id = r.user_id WHERE u.email = :e").param("e", email)
                .query(Integer.class).single()).isZero();

        // a API não responde mais pela conta, nem com o token antigo
        ApiClient stale = client();
        stale.setCookie("refresh_token", refresh);
        stale.post("/api/v1/auth/refresh", null).andExpect(status().isUnauthorized());
        client().post("/api/v1/auth/login", Map.of("email", email, "password", PASSWORD)).andExpect(status().isUnauthorized());

        // dados de outros usuários ficam intactos
        other.get("/api/v1/counters").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void conta_excluida_pode_ser_recriada_como_novo_usuario() throws Exception {
        String email = newEmail();
        ApiClient c = verifiedUser(email);
        String oldId = c.json(c.get("/api/v1/users/me")).get("id").asText();
        c.delete("/api/v1/users/me").andExpect(status().isNoContent());

        ApiClient fresh = verifiedUser(email);
        assertThat(fresh.json(fresh.get("/api/v1/users/me")).get("id").asText()).isNotEqualTo(oldId);
        fresh.get("/api/v1/counters").andExpect(jsonPath("$.length()").value(0));
    }
}
