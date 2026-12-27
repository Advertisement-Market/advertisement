package com.theadbasket.backend.config;

import com.theadbasket.backend.security.JwtAuthenticationFilter;
import com.theadbasket.backend.security.RestAccessDeniedHandler;
import com.theadbasket.backend.security.RestAuthenticationEntryPoint;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Stateless JWT security. Auth endpoints, the ping, actuator health/metrics and the H2
 * console (dev) are public; everything else requires a valid bearer token.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private static final String[] PUBLIC_PATHS = {
        // Auth endpoints that must be reachable without a token (NOT /api/auth/me).
        "/api/auth/register", "/api/auth/register/**",
        "/api/auth/login", "/api/auth/google", "/api/auth/refresh", "/api/auth/logout",
        "/api/auth/forgot-password", "/api/auth/reset-password",
        "/api/ping",
        "/actuator/health", "/actuator/health/**", "/actuator/info", "/actuator/prometheus",
        "/h2-console/**"
    };

    private static final String[] PUBLIC_GET_PATHS = {
        // Config-driven billboard lookups feed the owner form before sign-in.
        "/api/lov/**",
        // Public media delivery
        "/api/media/**",
        // Public billboard availability calendar
        "/api/listings/*/availability",
        // Public billboard marketplace reads (HomePage showcase). Read-only DTOs that expose only
        // ACTIVE listings and never owner PII, street address, moderation notes or legal documents.
        "/api/billboards/**"
    };

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;
    private final RestAccessDeniedHandler accessDeniedHandler;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter,
                          RestAuthenticationEntryPoint authenticationEntryPoint,
                          RestAccessDeniedHandler accessDeniedHandler) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.authenticationEntryPoint = authenticationEntryPoint;
        this.accessDeniedHandler = accessDeniedHandler;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http,
                                                   CorsConfigurationSource corsConfigurationSource) throws Exception {
        http
            .csrf(csrf -> csrf.disable())
            .cors(cors -> cors.configurationSource(corsConfigurationSource))
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                // Private legal documents live under /api/media/documents/** on disk but must never
                // be served from the public media path. Deny every HTTP method here (before the
                // permitAll below) so HEAD and other methods cannot probe them either; they are
                // served only via the authenticated owner endpoint
                // GET /api/owner/listings/{id}/media/{mediaId}/raw.
                .requestMatchers("/api/media/documents/**").denyAll()
                .requestMatchers("/api/media/private/**").denyAll()
                .requestMatchers(HttpMethod.GET, PUBLIC_GET_PATHS).permitAll()
                .requestMatchers(PUBLIC_PATHS).permitAll()
                // Authenticated role onboarding (MEMBER -> marketplace role).
                // Missing/expired/invalid JWT triggers RestAuthenticationEntryPoint (HTTP 401 AUTHENTICATION_REQUIRED).
                .requestMatchers("/api/onboarding/**").authenticated()
                // Role-scoped API namespaces (MEMBER accounts must onboard into a role first).
                // A signed-in user without the role gets RestAccessDeniedHandler (HTTP 403 ACCESS_DENIED).
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/advertiser/**").hasRole("ADVERTISER")
                .requestMatchers("/api/owner/**").hasRole("OWNER")
                .requestMatchers("/api/agency/**").hasRole("AGENCY")
                .anyRequest().authenticated())
            .exceptionHandling(ex -> ex
                    .authenticationEntryPoint(authenticationEntryPoint)
                    .accessDeniedHandler(accessDeniedHandler))
            .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
            .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(CorsProperties corsProperties) {
        CorsConfiguration config = new CorsConfiguration();
        // Allowed browser origins come from app.cors.allowed-origins (CORS_ALLOWED_ORIGINS).
        config.setAllowedOrigins(corsProperties.allowedOrigins());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("ETag", "Retry-After"));
        config.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
