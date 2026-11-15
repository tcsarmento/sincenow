package app.contador.auth;

import app.contador.common.ApiException;
import java.util.List;
import java.util.Set;

/** RN018: 10 a 128 caracteres e fora da lista de senhas comuns. */
public final class PasswordPolicy {
    private PasswordPolicy() {}

    public static final int MIN = 10;
    public static final int MAX = 128;

    // Lista curta embutida; trocar por uma lista maior (ex.: top 10 mil) antes do lançamento.
    private static final Set<String> COMMON = Set.of(
            "password12", "password123", "password1234", "1234567890", "12345678910", "123456789012",
            "qwertyuiop", "qwerty12345", "1q2w3e4r5t", "abcdefghij", "iloveyou123", "senha12345",
            "senha123456", "mudar12345", "brasil12345", "admin12345", "letmein1234", "welcome123",
            "0123456789", "9876543210", "aaaaaaaaaa", "1111111111", "0000000000", "passw0rd123");

    public static void validate(String password, String email) {
        if (password == null || password.length() < MIN) throw weak("PASSWORD_TOO_SHORT");
        if (password.length() > MAX) throw weak("PASSWORD_TOO_LONG");
        String lower = password.toLowerCase();
        if (COMMON.contains(lower) || lower.equals(email)) throw weak("PASSWORD_TOO_COMMON");
    }

    private static ApiException weak(String code) {
        return ApiException.validation(List.of(code));
    }
}
