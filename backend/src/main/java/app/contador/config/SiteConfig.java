package app.contador.config;

import java.io.IOException;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

/**
 * Serve o site (PWA) empacotado em classpath:/static, na mesma origem da API (hospedagem de um serviço só).
 * Rotas do app (/verify-email, /reset-password...) caem no index.html; /api e /actuator nunca caem nele.
 * Sem o site empacotado (desenvolvimento e testes) nada é servido.
 */
@Configuration
public class SiteConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // Arquivos com hash no nome: cache longo.
        registry.addResourceHandler("/assets/**")
                .addResourceLocations("classpath:/static/assets/")
                .setCacheControl(CacheControl.maxAge(java.time.Duration.ofDays(365)).immutable());
        // O resto (index, sw.js, manifest) precisa revalidar para as atualizações chegarem.
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/")
                .setCacheControl(CacheControl.noCache())
                .resourceChain(true)
                .addResolver(new SpaFallbackResolver());
    }

    static class SpaFallbackResolver extends PathResourceResolver {
        @Override
        protected Resource getResource(String resourcePath, Resource location) throws IOException {
            Resource requested = super.getResource(resourcePath, location);
            if (requested != null) return requested;
            boolean isRoute = !resourcePath.startsWith("api/") && !resourcePath.startsWith("actuator/")
                    && !resourcePath.contains(".");
            if (!isRoute) return null;
            Resource index = new ClassPathResource("static/index.html");
            return index.exists() ? index : null;
        }
    }
}
