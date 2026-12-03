package com.theadbasket.backend.email;

import java.util.concurrent.CompletableFuture;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * No-op {@link EmailService} used when {@code app.mail.enabled} is false or unset — the
 * default for dev, test, and CI. It records intent and sends nothing, so the application
 * boots and runs with no SMTP configuration and no {@code JavaMailSender} bean required.
 *
 * <p>Only the recipient (masked) and subject are logged — never the HTML body, which may
 * carry password-reset tokens or other secrets. This keeps a dev/test log sink from leaking
 * sensitive content, and it is never active in staging or prod (where mail is enabled).
 */
@Service
@ConditionalOnProperty(prefix = "app.mail", name = "enabled", havingValue = "false", matchIfMissing = true)
public class LoggingEmailService implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(LoggingEmailService.class);

    @Override
    public CompletableFuture<Void> sendHtmlEmail(String to, String subject, String htmlBody) {
        log.info("Email disabled (app.mail.enabled=false); not sending message to {} [subject=\"{}\"]",
                EmailService.maskEmail(to), subject);
        return CompletableFuture.completedFuture(null);
    }
}
