package com.theadbasket.backend.email;

import java.util.concurrent.CompletableFuture;

/**
 * Sends outbound transactional email. Callers (password reset, verification, …) depend on
 * this abstraction, never on a concrete transport, so the delivery mechanism is swappable:
 *
 * <ul>
 *   <li>{@link SmtpEmailService} — dispatches via SMTP when {@code app.mail.enabled=true}.</li>
 *   <li>{@link LoggingEmailService} — a no-op sink used when mail is disabled or unset
 *       (dev, test, CI); it requires no {@code JavaMailSender}, so the app boots without any
 *       SMTP configuration.</li>
 * </ul>
 *
 * <p>A future provider (Amazon SES, Resend, SendGrid, …) is a drop-in implementation of this
 * interface; nothing in the calling code changes.
 */
public interface EmailService {

    /**
     * Sends an HTML email. Dispatch is asynchronous and best-effort — the returned future
     * always completes normally (send failures are logged, not thrown), so a caller's
     * transaction is never rolled back because mail could not be delivered. Callers may
     * ignore the future (fire-and-forget) or await it (e.g. in tests).
     *
     * @param to       recipient address
     * @param subject  message subject
     * @param htmlBody fully-rendered HTML body
     */
    CompletableFuture<Void> sendHtmlEmail(String to, String subject, String htmlBody);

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
