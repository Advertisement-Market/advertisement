package com.theadbasket.backend.email;

import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CompletableFuture;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import com.theadbasket.backend.config.MailProperties;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

/**
 * Sends outbound transactional HTML email through the configured SMTP transport.
 *
 * <p>Dispatch runs on the dedicated {@code emailTaskExecutor} (see
 * {@link com.theadbasket.backend.config.AsyncConfig}) so a slow or unreachable SMTP host
 * never blocks the request thread. Delivery is best-effort: any failure is logged and
 * swallowed rather than propagated, because a transactional side effect (e.g. a password
 * reset request) must not fail just because the mail could not be sent.
 *
 * <p>Sending is gated by {@code app.mail.enabled}; when disabled the call is a no-op that
 * logs the intent, which keeps dev and CI from dispatching real mail.
 */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;
    private final MailProperties mailProperties;

    public EmailService(JavaMailSender mailSender, MailProperties mailProperties) {
        this.mailSender = mailSender;
        this.mailProperties = mailProperties;
    }

    /**
     * Sends an HTML email asynchronously.
     *
     * @param to       recipient address
     * @param subject  message subject
     * @param htmlBody fully-rendered HTML body
     * @return a future that completes when the attempt finishes (always normally — send
     *         failures are logged, not thrown). Callers may ignore it for fire-and-forget,
     *         or await it (e.g. in tests) for deterministic completion.
     */
    @Async("emailTaskExecutor")
    public CompletableFuture<Void> sendHtmlEmail(String to, String subject, String htmlBody) {
        if (!mailProperties.enabled()) {
            log.info("Email disabled (app.mail.enabled=false); skipping message to {} [subject=\"{}\"]",
                    maskEmail(to), subject);
            return CompletableFuture.completedFuture(null);
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, StandardCharsets.UTF_8.name());
            helper.setFrom(mailProperties.from(), mailProperties.fromName());
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(htmlBody, true);
            mailSender.send(message);
            log.info("Sent email to {} [subject=\"{}\"]", maskEmail(to), subject);
        } catch (MailException | MessagingException | UnsupportedEncodingException e) {
            // Best-effort: never let a mail failure break the caller's transaction.
            log.error("Failed to send email to {} [subject=\"{}\"]: {}",
                    maskEmail(to), subject, e.getMessage(), e);
        }
        return CompletableFuture.completedFuture(null);
    }

    /**
     * Masks an email address for logging so inboxes are not written verbatim to logs
     * (e.g. {@code jane.doe@example.com} -> {@code j***@example.com}).
     */
    static String maskEmail(String email) {
        if (email == null || email.isBlank()) {
            return "<none>";
        }
        int at = email.indexOf('@');
        if (at <= 0) {
            // No local part to reveal; mask the whole thing.
            return "***";
        }
        return email.charAt(0) + "***" + email.substring(at);
    }
}
