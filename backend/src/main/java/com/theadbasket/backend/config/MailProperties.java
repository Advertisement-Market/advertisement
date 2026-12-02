package com.theadbasket.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Application-level email settings, bound from {@code app.mail.*}.
 *
 * <p>The SMTP transport itself (host, port, credentials, TLS) is configured under
 * {@code spring.mail.*} and consumed by Spring Boot's auto-configured
 * {@code JavaMailSender}. These properties only cover concerns the transport does not:
 * whether sending is switched on, and the envelope "From" identity.
 *
 * @param enabled  master switch; when {@code false} {@code EmailService} logs and skips
 *                 the send so dev/CI never dispatch mail unless explicitly wired up.
 *                 Override via {@code MAIL_ENABLED}.
 * @param from     envelope "From" address (override via {@code MAIL_FROM}). Should be a
 *                 domain verified with the SMTP provider.
 * @param fromName human-readable sender name shown in the recipient's client
 *                 (override via {@code MAIL_FROM_NAME}).
 */
@ConfigurationProperties(prefix = "app.mail")
public record MailProperties(
        boolean enabled,
        String from,
        String fromName
) {
}
