package app.contador.auth;

import static app.contador.common.Db.instant;
import static app.contador.common.Db.ts;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Acesso às três tabelas de tokens opacos; só o hash é guardado. */
@Repository
public class TokenRepository {
    public enum Kind {
        REFRESH("refresh_tokens", "revoked_at"),
        PASSWORD_RESET("password_reset_tokens", "used_at"),
        EMAIL_VERIFICATION("email_verification_tokens", "used_at");

        final String table;
        final String consumedColumn;

        Kind(String table, String consumedColumn) {
            this.table = table;
            this.consumedColumn = consumedColumn;
        }
    }

    public record TokenRow(UUID id, UUID userId, Instant expiresAt, Instant consumedAt) {}

    private final JdbcClient jdbc;

    public TokenRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void create(Kind kind, UUID userId, String hash, Instant expiresAt, Instant now) {
        jdbc.sql("INSERT INTO " + kind.table + " (id, user_id, token_hash, expires_at, created_at) "
                        + "VALUES (:id, :user, :hash, :exp, :now)")
                .param("id", UUID.randomUUID()).param("user", userId).param("hash", hash)
                .param("exp", ts(expiresAt)).param("now", ts(now)).update();
    }

    public Optional<TokenRow> find(Kind kind, String hash) {
        return jdbc.sql("SELECT id, user_id, expires_at, " + kind.consumedColumn + " AS consumed_at FROM "
                        + kind.table + " WHERE token_hash = :hash")
                .param("hash", hash)
                .query((rs, i) -> new TokenRow(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class),
                        instant(rs, "expires_at"), instant(rs, "consumed_at")))
                .optional();
    }

    /** Marca como usado/revogado de forma atômica; falso se alguém chegou antes. */
    public boolean consume(Kind kind, UUID id, Instant now) {
        return jdbc.sql("UPDATE " + kind.table + " SET " + kind.consumedColumn + " = :now WHERE id = :id AND "
                        + kind.consumedColumn + " IS NULL")
                .param("id", id).param("now", ts(now)).update() == 1;
    }

    public void consumeAllForUser(Kind kind, UUID userId, Instant now) {
        jdbc.sql("UPDATE " + kind.table + " SET " + kind.consumedColumn + " = :now WHERE user_id = :user AND "
                        + kind.consumedColumn + " IS NULL")
                .param("user", userId).param("now", ts(now)).update();
    }
}
