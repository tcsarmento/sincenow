package app.contador.config;

import app.contador.auth.AuthController;
import app.contador.auth.AuthUser;
import app.contador.auth.TokenService;
import app.contador.auth.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Lê o access token do cookie HttpOnly e confere que o usuário ainda existe.
 * Consultar o banco a cada requisição garante que uma conta excluída perde o acesso na hora (RN016).
 */
public class JwtCookieFilter extends OncePerRequestFilter {
    private final TokenService tokens;
    private final UserRepository users;

    public JwtCookieFilter(TokenService tokens, UserRepository users) {
        this.tokens = tokens;
        this.users = users;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String token = null;
        if (req.getCookies() != null) {
            for (Cookie c : req.getCookies()) {
                if (AuthController.ACCESS_COOKIE.equals(c.getName())) token = c.getValue();
            }
        }
        if (token != null) {
            tokens.parseAccessToken(token).flatMap(users::findById).ifPresent(user -> {
                var principal = new AuthUser(user.id(), user.email(), user.verified());
                SecurityContextHolder.getContext()
                        .setAuthentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()));
            });
        }
        chain.doFilter(req, res);
    }
}
