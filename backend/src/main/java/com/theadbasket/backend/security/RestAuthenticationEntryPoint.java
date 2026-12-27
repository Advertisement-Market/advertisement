package com.theadbasket.backend.security;

import com.theadbasket.backend.common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.context.MessageSource;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;

/**
 * Returns a JSON 401 (matching {@link com.theadbasket.backend.common.web.ApiError}'s shape,
 * including the stable {@code errorCode}) instead of a redirect when authentication is missing or
 * invalid. The body is written by {@link SecurityErrorResponseWriter}; the message is resolved
 * from {@code messages.properties} so no user-facing text is hardcoded here.
 */
@Component
public class RestAuthenticationEntryPoint implements AuthenticationEntryPoint {

    private final MessageSource messageSource;

    public RestAuthenticationEntryPoint(MessageSource messageSource) {
        this.messageSource = messageSource;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException authException) throws IOException {
        SecurityErrorResponseWriter.write(request, response, HttpStatus.UNAUTHORIZED,
                ErrorCode.AUTHENTICATION_REQUIRED, messageSource);
    }
}
