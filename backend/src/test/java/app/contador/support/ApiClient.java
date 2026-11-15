package app.contador.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/** Cliente de teste com "cookie jar", como um navegador. */
public class ApiClient {
    private final MockMvc mvc;
    private final ObjectMapper mapper;
    private final String ip;
    private final Map<String, String> jar = new LinkedHashMap<>();
    public boolean csrf = true;

    public ApiClient(MockMvc mvc, ObjectMapper mapper, String ip) {
        this.mvc = mvc;
        this.mapper = mapper;
        this.ip = ip;
    }

    public ResultActions send(String method, String url, Object body, Map<String, String> headers) throws Exception {
        MockHttpServletRequestBuilder b = MockMvcRequestBuilders.request(org.springframework.http.HttpMethod.valueOf(method), url)
                .with(r -> { r.setRemoteAddr(ip); return r; });
        if (body != null) {
            b.contentType(MediaType.APPLICATION_JSON).content(body instanceof byte[] bytes ? bytes : mapper.writeValueAsBytes(body));
        }
        if (csrf) b.header("X-Requested-With", "contador");
        headers.forEach(b::header);
        if (!jar.isEmpty()) b.cookie(jar.entrySet().stream().map(e -> new Cookie(e.getKey(), e.getValue())).toArray(Cookie[]::new));
        ResultActions result = mvc.perform(b);
        store(result.andReturn());
        return result;
    }

    public ResultActions get(String url) throws Exception { return send("GET", url, null, Map.of()); }
    public ResultActions post(String url, Object body) throws Exception { return send("POST", url, body, Map.of()); }
    public ResultActions patch(String url, Object body) throws Exception { return send("PATCH", url, body, Map.of()); }
    public ResultActions delete(String url) throws Exception { return send("DELETE", url, null, Map.of()); }

    private void store(MvcResult r) {
        for (String header : r.getResponse().getHeaders(HttpHeaders.SET_COOKIE)) {
            String[] parts = header.split(";");
            String[] nv = parts[0].split("=", 2);
            boolean expired = header.contains("Max-Age=0") || nv.length < 2 || nv[1].isEmpty();
            if (expired) jar.remove(nv[0]);
            else jar.put(nv[0], nv[1]);
        }
    }

    public boolean hasCookie(String name) { return jar.containsKey(name); }
    public String cookie(String name) { return jar.get(name); }
    public void setCookie(String name, String value) { jar.put(name, value); }

    public JsonNode json(ResultActions r) throws Exception {
        String content = r.andReturn().getResponse().getContentAsString();
        return content.isEmpty() ? mapper.nullNode() : mapper.readTree(content);
    }
}
