package com.theadbasket.backend.security;

import com.theadbasket.backend.common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;

/**
 * Writes the JSON error body for failures raised inside the Spring Security filter chain
 * (401 from {@link RestAuthenticationEntryPoint}, 403 from {@link RestAccessDeniedHandler}).
 *
 * <p>The body matches {@link com.theadbasket.backend.common.web.ApiError}'s shape, including the
 * stable {@code errorCode}. It is written directly, without {@code sendError}, so the servlet
 * container never re-dispatches to {@code /error}; that re-dispatch runs unauthenticated and would
 * turn a 403 into a 401. JSON is built by hand to avoid coupling to a specific Jackson version; the
 * message is still resolved from {@code messages.properties}.
 */
final class SecurityErrorResponseWriter {

    private SecurityErrorResponseWriter() {
    }

    static void write(HttpServletRequest request, HttpServletResponse response, HttpStatus status,
                      ErrorCode errorCode, MessageSource messageSource) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        String message = messageSource.getMessage(
                errorCode.messageKey(), null, LocaleContextHolder.getLocale());
        String body = "{"
                + "\"timestamp\":\"" + Instant.now() + "\","
                + "\"status\":" + status.value() + ","
                + "\"error\":\"" + escape(status.getReasonPhrase()) + "\","
                + "\"errorCode\":\"" + errorCode.name() + "\","
                + "\"message\":\"" + escape(message) + "\","
                + "\"path\":\"" + escape(request.getRequestURI()) + "\""
                + "}";
        response.getWriter().write(body);
    }

    private static String escape(String value) {
        return value == null ? "" : value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
