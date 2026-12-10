package app.contador.counter;

import static app.contador.common.Db.instant;
import static app.contador.common.Db.ts;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class CounterRepository {
    public record CounterRow(UUID id, UUID userId, String name, String description, CounterType type,
                             LocalDate startDate, LocalDate targetDate, String timezoneId, String icon, String color,
                             boolean favorite, long version, Instant createdAt, Instant updatedAt,
                             String source, String holidayKey) {}

    public record EventRow(UUID id, UUID counterId, String eventType, Instant eventDate, String origin,
                           Instant clientEventAt, String description, Instant createdAt) {}

    public record AuditRow(UUID id, UUID counterId, String action, String oldValue, String newValue, Instant createdAt) {}

    private static final String COLS = "id, user_id, name, description, type, start_date, target_date, timezone_id, "
            + "icon, color, favorite, version, created_at, updated_at, source, holiday_key";
    private static final String EVENT_COLS = "id, counter_id, event_type, event_date, origin, client_event_at, description, created_at";

    private final JdbcClient jdbc;

    public CounterRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static CounterRow map(ResultSet rs, int i) throws SQLException {
        return new CounterRow(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class), rs.getString("name"),
                rs.getString("description"), CounterType.valueOf(rs.getString("type")),
                rs.getObject("start_date", LocalDate.class), rs.getObject("target_date", LocalDate.class),
                rs.getString("timezone_id"), rs.getString("icon"), rs.getString("color"), rs.getBoolean("favorite"),
                rs.getLong("version"), instant(rs, "created_at"), instant(rs, "updated_at"),
                rs.getString("source"), rs.getString("holiday_key"));
    }

    private static EventRow mapEvent(ResultSet rs, int i) throws SQLException {
        return new EventRow(rs.getObject("id", UUID.class), rs.getObject("counter_id", UUID.class),
                rs.getString("event_type"), instant(rs, "event_date"), rs.getString("origin"),
                instant(rs, "client_event_at"), rs.getString("description"), instant(rs, "created_at"));
    }

    /** Falso se o id já existe (de qualquer usuário). */
    public boolean insert(CounterRow c) {
        return jdbc.sql("""
                INSERT INTO counters (id, user_id, name, description, type, start_date, target_date, timezone_id,
                                      icon, color, favorite, version, created_at, updated_at, source, holiday_key)
                VALUES (:id, :user, :name, :desc, :type, :start, :target, :tz, :icon, :color, :fav, 0, :now, :now,
                        :source, :hkey)
                ON CONFLICT DO NOTHING""")
                .param("id", c.id()).param("user", c.userId()).param("name", c.name()).param("desc", c.description())
                .param("type", c.type().name()).param("start", c.startDate()).param("target", c.targetDate())
                .param("tz", c.timezoneId()).param("icon", c.icon()).param("color", c.color())
                .param("fav", c.favorite()).param("now", ts(c.createdAt()))
                .param("source", c.source()).param("hkey", c.holidayKey())
                .update() == 1;
    }

    /** Sempre filtra pelo dono (RN024): contador alheio equivale a inexistente. */
    public Optional<CounterRow> find(UUID id, UUID userId) {
        return jdbc.sql("SELECT " + COLS + " FROM counters WHERE id = :id AND user_id = :user")
                .param("id", id).param("user", userId).query(CounterRepository::map).optional();
    }

    public Optional<CounterRow> findByHolidayKey(UUID userId, String holidayKey) {
        return jdbc.sql("SELECT " + COLS + " FROM counters WHERE user_id = :user AND holiday_key = :key")
                .param("user", userId).param("key", holidayKey).query(CounterRepository::map).optional();
    }

    public List<CounterRow> list(UUID userId) {
        return jdbc.sql("SELECT " + COLS + " FROM counters WHERE user_id = :user ORDER BY favorite DESC, created_at DESC")
                .param("user", userId).query(CounterRepository::map).list();
    }

    /** Atualiza só se a versão ainda for a esperada; devolve o número de linhas alteradas. */
    public int updateFields(UUID id, UUID userId, long expectedVersion, String name, String description,
                            LocalDate targetDate, String icon, String color, boolean favorite, Instant now) {
        return jdbc.sql("""
                UPDATE counters SET name = :name, description = :desc, target_date = :target, icon = :icon,
                       color = :color, favorite = :fav, version = version + 1, updated_at = :now
                WHERE id = :id AND user_id = :user AND version = :ver""")
                .param("name", name).param("desc", description).param("target", targetDate).param("icon", icon)
                .param("color", color).param("fav", favorite).param("now", ts(now)).param("id", id)
                .param("user", userId).param("ver", expectedVersion).update();
    }

    public int updateStartDate(UUID id, UUID userId, long expectedVersion, LocalDate startDate, Instant now) {
        return jdbc.sql("""
                UPDATE counters SET start_date = :start, version = version + 1, updated_at = :now
                WHERE id = :id AND user_id = :user AND version = :ver""")
                .param("start", startDate).param("now", ts(now)).param("id", id).param("user", userId)
                .param("ver", expectedVersion).update();
    }

    public boolean delete(UUID id, UUID userId) {
        return jdbc.sql("DELETE FROM counters WHERE id = :id AND user_id = :user")
                .param("id", id).param("user", userId).update() == 1;
    }

    public Optional<Instant> lastReset(UUID counterId) {
        return jdbc.sql("SELECT max(event_date) AS last FROM counter_events WHERE counter_id = :id AND event_type = 'RESET'")
                .param("id", counterId).query((rs, i) -> instant(rs, "last")).optional()
                .filter(java.util.Objects::nonNull);
    }

    /** Insere o evento; falso se o id já existe (idempotência, RN014). */
    public boolean insertEvent(UUID id, UUID counterId, Instant eventDate, String origin, Instant clientEventAt,
                               String description, Instant now) {
        return jdbc.sql("""
                INSERT INTO counter_events (id, counter_id, event_type, event_date, origin, client_event_at, description, created_at)
                VALUES (:id, :counter, 'RESET', :date, :origin, :client, :desc, :now)
                ON CONFLICT (id) DO NOTHING""")
                .param("id", id).param("counter", counterId).param("date", ts(eventDate)).param("origin", origin)
                .param("client", ts(clientEventAt)).param("desc", description).param("now", ts(now)).update() == 1;
    }

    public Optional<EventRow> findEvent(UUID id) {
        return jdbc.sql("SELECT " + EVENT_COLS + " FROM counter_events WHERE id = :id")
                .param("id", id).query(CounterRepository::mapEvent).optional();
    }

    public List<EventRow> events(UUID counterId) {
        return jdbc.sql("SELECT " + EVENT_COLS + " FROM counter_events WHERE counter_id = :id ORDER BY event_date DESC")
                .param("id", counterId).query(CounterRepository::mapEvent).list();
    }

    public void insertAudit(UUID counterId, String action, String oldJson, String newJson, Instant now) {
        jdbc.sql("""
                INSERT INTO counter_audit_events (id, counter_id, action, old_value, new_value, created_at)
                VALUES (:id, :counter, :action, CAST(:old AS jsonb), CAST(:new AS jsonb), :now)""")
                .param("id", UUID.randomUUID()).param("counter", counterId).param("action", action)
                .param("old", oldJson).param("new", newJson).param("now", ts(now)).update();
    }

    public List<AuditRow> audit(UUID counterId) {
        return jdbc.sql("""
                SELECT id, counter_id, action, old_value::text AS old_value, new_value::text AS new_value, created_at
                FROM counter_audit_events WHERE counter_id = :id ORDER BY created_at DESC""")
                .param("id", counterId)
                .query((rs, i) -> new AuditRow(rs.getObject("id", UUID.class), rs.getObject("counter_id", UUID.class),
                        rs.getString("action"), rs.getString("old_value"), rs.getString("new_value"),
                        instant(rs, "created_at")))
                .list();
    }
}
