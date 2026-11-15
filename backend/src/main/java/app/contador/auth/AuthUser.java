package app.contador.auth;

import app.contador.common.ApiException;
import java.util.UUID;
import org.springframework.http.HttpStatus;

/** Usuário autenticado da requisição atual. */
public record AuthUser(UUID id, String email, boolean emailVerified) {

    /** RN022: operações de sincronização exigem e-mail confirmado. */
    public AuthUser requireVerified() {
        if (!emailVerified) {
            throw new ApiException(HttpStatus.FORBIDDEN, "EMAIL_NOT_VERIFIED");
        }
        return this;
    }
}
