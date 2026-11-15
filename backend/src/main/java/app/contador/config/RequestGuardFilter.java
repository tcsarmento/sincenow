package app.contador.config;

import app.contador.common.ApiError;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Primeira barreira de cada requisição:
 * - CSRF (RN019): métodos que alteram dados exigem o cabeçalho customizado, que um formulário cross-site não consegue enviar;
 * - tamanho máximo do corpo (RN020).
 */
public class RequestGuardFilter extends OncePerRequestFilter {
    public static final String CSRF_HEADER = "X-Requested-With";
    public static final String CSRF_VALUE = "contador";
    private static final Set<String> SAFE = Set.of("GET", "HEAD", "OPTIONS", "TRACE");

    private final ObjectMapper mapper;
    private final long maxBodyBytes;

    public RequestGuardFilter(ObjectMapper mapper, long maxBodyBytes) {
        this.mapper = mapper;
        this.maxBodyBytes = maxBodyBytes;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        if (!SAFE.contains(req.getMethod())) {
            if (!CSRF_VALUE.equals(req.getHeader(CSRF_HEADER))) {
                reject(res, HttpStatus.FORBIDDEN, "CSRF_REJECTED");
                return;
            }
            if (req.getContentLengthLong() > maxBodyBytes) {
                reject(res, HttpStatus.PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE");
                return;
            }
        }
        chain.doFilter(req, res);
    }

    private void reject(HttpServletResponse res, HttpStatus status, String code) throws IOException {
        res.setStatus(status.value());
        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
        mapper.writeValue(res.getOutputStream(), new ApiError(code, List.of(code), null));
    }
}
