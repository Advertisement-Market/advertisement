package com.theadbasket.backend.email;

import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CompletableFuture;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import com.theadbasket.backend.config.MailProperties;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

/**
 * SMTP implementation of {@link EmailService}, active only when {@code app.mail.enabled=true}.
 * Gating by bean selection (rather than an in-method flag) means a {@code JavaMailSender} is
 * only required where mail is actually turned on; dev/test/CI use {@link LoggingEmailService}.
 *
 * <p>Dispatch runs on the dedicated {@code emailTaskExecutor} (see
 * {@link com.theadbasket.backend.config.AsyncConfig}) so a slow or unreachable SMTP host never
 * blocks the request thread, and is best-effort: any failure is logged (recipient masked) and
 * swallowed rather than propagated.
 */
@Service
@ConditionalOnProperty(prefix = "app.mail", name = "enabled", havingValue = "true")
public class SmtpEmailService implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(SmtpEmailService.class);

    private final JavaMailSender mailSender;
    private final MailProperties mailProperties;

    public SmtpEmailService(JavaMailSender mailSender, MailProperties mailProperties) {
        this.mailSender = mailSender;
        this.mailProperties = mailProperties;
    }

    @Override
    @Async("emailTaskExecutor")
    public CompletableFuture<Void> sendHtmlEmail(String to, String subject, String htmlBody) {
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, StandardCharsets.UTF_8.name());
            helper.setFrom(mailProperties.from(), mailProperties.fromName());
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(htmlBody, true);
            mailSender.send(message);
            log.info("Sent email to {} [subject=\"{}\"]", EmailService.maskEmail(to), subject);
        } catch (MailException | MessagingException | UnsupportedEncodingException e) {
            // Best-effort: never let a mail failure break the caller's transaction.
            log.error("Failed to send email to {} [subject=\"{}\"]: {}",
                    EmailService.maskEmail(to), subject, e.getMessage(), e);
        }
        return CompletableFuture.completedFuture(null);
    }
}
