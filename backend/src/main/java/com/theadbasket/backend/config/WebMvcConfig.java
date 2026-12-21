package com.theadbasket.backend.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Registers security headers for {@code /api/media/**}. Asset bytes are streamed by
 * {@code MediaController} via {@code ObjectStore} so no {@code java.nio.file.Path} handling lives
 * in web configuration.
 */
@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new MediaSecurityHeadersInterceptor())
                .addPathPatterns("/api/media/**");
    }

    public static class MediaSecurityHeadersInterceptor implements HandlerInterceptor {
        @Override
        public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
            response.setHeader("X-Content-Type-Options", "nosniff");
            response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");

            String uri = request.getRequestURI();
            String ext = "bin";
            int dotIdx = uri.lastIndexOf('.');
            if (dotIdx > 0 && dotIdx < uri.length() - 1) {
                String candidate = uri.substring(dotIdx + 1).toLowerCase();
                if (candidate.matches("^[a-z0-9]{2,5}$")) {
                    ext = candidate;
                }
            }
            response.setHeader("Content-Disposition", "inline; filename=\"asset." + ext + "\"");
            return true;
        }
    }
}
