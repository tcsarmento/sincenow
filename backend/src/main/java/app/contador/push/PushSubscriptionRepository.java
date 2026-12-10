package app.contador.push;

import static app.contador.common.Db.instant;
import static app.contador.common.Db.ts;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PushSubscriptionRepository {
    public record Row(UUID id, UUID userId, String endpoint, String p256dh, String auth, String userAgent,
                      Instant createdAt, Instant lastSeenAt) {}

    private final JdbcClient jdbc;

    public PushSubscriptionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** O endpoint é único: registrar de novo atualiza chaves e dono (o dispositivo trocou de conta). */
    public UUID upsert(UUID userId, String endpoint, String p256dh, String auth, String userAgent, Instant now) {
        return jdbc.sql("""
                INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent, created_at, last_seen_at)
                VALUES (:id, :user, :endpoint, :p256dh, :auth, :ua, :now, :now)
                ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh,
                    auth = EXCLUDED.auth, user_agent = EXCLUDED.user_agent, last_seen_at = EXCLUDED.last_seen_at
                RETURNING id""")
                .param("id", UUID.randomUUID()).param("user", userId).param("endpoint", endpoint)
                .param("p256dh", p256dh).param("auth", auth).param("ua", userAgent).param("now", ts(now))
                .query(UUID.class).single();
    }

    public List<Row> list(UUID userId) {
        return jdbc.sql("SELECT id, user_id, endpoint, p256dh, auth, user_agent, created_at, last_seen_at "
                        + "FROM push_subscriptions WHERE user_id = :user ORDER BY created_at")
                .param("user", userId)
                .query((rs, i) -> new Row(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class),
                        rs.getString("endpoint"), rs.getString("p256dh"), rs.getString("auth"),
                        rs.getString("user_agent"), instant(rs, "created_at"), instant(rs, "last_seen_at")))
                .list();
    }

    /** Sempre filtra pelo dono: subscription alheia equivale a inexistente. */
    public boolean delete(UUID id, UUID userId) {
        return jdbc.sql("DELETE FROM push_subscriptions WHERE id = :id AND user_id = :user")
                .param("id", id).param("user", userId).update() == 1;
    }

    public void deleteById(UUID id) {
        jdbc.sql("DELETE FROM push_subscriptions WHERE id = :id").param("id", id).update();
    }

    /** Mantém no máximo `max` dispositivos: remove os menos recentemente vistos, preservando `keep`. */
    public int trim(UUID userId, int max, UUID keep) {
        return jdbc.sql("""
                DELETE FROM push_subscriptions WHERE id IN (
                    SELECT id FROM push_subscriptions WHERE user_id = :user AND id <> :keep
                    ORDER BY last_seen_at DESC, created_at DESC OFFSET :skip)""")
                .param("user", userId).param("keep", keep).param("skip", Math.max(0, max - 1)).update();
    }
}
