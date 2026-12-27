package com.theadbasket.backend.security;

import com.theadbasket.backend.common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.MessageSource;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

/**
 * Returns a JSON 403 {@code ACCESS_DENIED} when an authenticated user lacks the role a route
 * requires (for example a signed-in owner calling {@code /api/admin/**}).
 *
 * <p>Spring Security's default handler calls {@code sendError(403)}, which re-dispatches to
 * {@code /error}. That dispatch is not authenticated, so it reached
 * {@link RestAuthenticationEntryPoint} and the client received 401 instead of 403. Writing the
 * response directly keeps the 403.
 */
@Component
public class RestAccessDeniedHandler implements AccessDeniedHandler {

    private static final Logger log = LoggerFactory.getLogger(RestAccessDeniedHandler.class);

    private final MessageSource messageSource;

    public RestAccessDeniedHandler(MessageSource messageSource) {
        this.messageSource = messageSource;
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException accessDeniedException) throws IOException {
        log.warn("Access denied on {} {}", request.getMethod(), request.getRequestURI());
        SecurityErrorResponseWriter.write(request, response, HttpStatus.FORBIDDEN,
                ErrorCode.ACCESS_DENIED, messageSource);
    }
}
