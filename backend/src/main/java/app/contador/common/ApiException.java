package app.contador.common;

import java.util.List;
import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final List<String> codes;
    private final Object details;

    public ApiException(HttpStatus status, String code) {
        this(status, code, List.of(code), null);
    }

    public ApiException(HttpStatus status, String code, List<String> codes, Object details) {
        super(code);
        this.status = status;
        this.code = code;
        this.codes = codes;
        this.details = details;
    }

    public static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    public static ApiException validation(List<String> codes) {
        return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION", codes, null);
    }

    public static ApiException validation(String code) {
        return validation(List.of(code));
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }
    public List<String> codes() { return codes; }
    public Object details() { return details; }
}
