package app.contador.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.web.filter.OncePerRequestFilter;

/** CSP por tipo de resposta: a API não carrega nada; o site só o que é da própria origem. */
public class CspFilter extends OncePerRequestFilter {
    static final String API = "default-src 'none'; frame-ancestors 'none'";
    static final String SITE = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            + "connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        res.setHeader("Content-Security-Policy", req.getRequestURI().startsWith("/api/") ? API : SITE);
        chain.doFilter(req, res);
    }
}
