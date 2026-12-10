package app.contador.auth;

import static app.contador.common.Db.instant;
import static app.contador.common.Db.ts;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {
    public record UserRow(UUID id, String email, String passwordHash, Instant emailVerifiedAt, Instant createdAt,
                          boolean genericPushText, boolean holidaysEnabled, String holidaysDismissed, String language) {
        public boolean verified() { return emailVerifiedAt != null; }
    }

    private final JdbcClient jdbc;

    public UserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static final String COLS = "id, email, password_hash, email_verified_at, created_at, generic_push_text, "
            + "holidays_enabled, holidays_dismissed::text AS holidays_dismissed, language";

    private static UserRow map(java.sql.ResultSet rs, int i) throws java.sql.SQLException {
        return new UserRow(rs.getObject("id", UUID.class), rs.getString("email"), rs.getString("password_hash"),
                instant(rs, "email_verified_at"), instant(rs, "created_at"),
                rs.getBoolean("generic_push_text"), rs.getBoolean("holidays_enabled"),
                rs.getString("holidays_dismissed"), rs.getString("language"));
    }

    public boolean insert(UUID id, String email, String hash, String language, Instant now) {
        return jdbc.sql("""
                INSERT INTO users (id, email, password_hash, language, created_at, updated_at)
                VALUES (:id, :email, :hash, :lang, :now, :now) ON CONFLICT (email) DO NOTHING""")
                .param("id", id).param("email", email).param("hash", hash).param("lang", language).param("now", ts(now))
                .update() == 1;
    }

    public Optional<UserRow> findByEmail(String email) {
        return jdbc.sql("SELECT " + COLS + " FROM users WHERE email = :email")
                .param("email", email).query(UserRepository::map).optional();
    }

    public Optional<UserRow> findById(UUID id) {
        return jdbc.sql("SELECT " + COLS + " FROM users WHERE id = :id")
                .param("id", id).query(UserRepository::map).optional();
    }

    public void markVerified(UUID id, Instant now) {
        jdbc.sql("UPDATE users SET email_verified_at = COALESCE(email_verified_at, :now), updated_at = :now WHERE id = :id")
                .param("id", id).param("now", ts(now)).update();
    }

    public void updatePassword(UUID id, String hash, Instant now) {
        jdbc.sql("UPDATE users SET password_hash = :hash, updated_at = :now WHERE id = :id")
                .param("id", id).param("hash", hash).param("now", ts(now)).update();
    }

    public void updateGenericPushText(UUID id, boolean value, Instant now) {
        jdbc.sql("UPDATE users SET generic_push_text = :v, updated_at = :now WHERE id = :id")
                .param("id", id).param("v", value).param("now", ts(now)).update();
    }

    public void updateLanguage(UUID id, String language, Instant now) {
        jdbc.sql("UPDATE users SET language = :l, updated_at = :now WHERE id = :id")
                .param("id", id).param("l", language).param("now", ts(now)).update();
    }

    public void updateHolidays(UUID id, Boolean enabled, String dismissedJson, Instant now) {
        jdbc.sql("""
                UPDATE users SET holidays_enabled = COALESCE(:en, holidays_enabled),
                       holidays_dismissed = COALESCE(CAST(:dis AS jsonb), holidays_dismissed), updated_at = :now
                WHERE id = :id""")
                .param("id", id).param("en", enabled).param("dis", dismissedJson).param("now", ts(now)).update();
    }

    /** Remove o usuário; tudo que depende dele cai em cascata (RN016). */
    public void delete(UUID id) {
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", id).update();
    }
}
