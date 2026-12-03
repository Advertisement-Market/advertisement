package com.theadbasket.backend.email;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.Test;

/**
 * Unit tests for {@link LoggingEmailService}: the no-op sink used when mail is disabled.
 * It must complete without any SMTP dependency and never throw.
 */
class LoggingEmailServiceTest {

    @Test
    void completesWithoutSendingAndNeedsNoMailSender() throws Exception {
        LoggingEmailService service = new LoggingEmailService();

        CompletableFuture<Void> result =
                service.sendHtmlEmail("jane.doe@example.com", "Welcome", "<p>secret token 123456</p>");

        // Returns an already-completed future; there is no transport to invoke.
        assertThat(result).isCompleted();
        assertThat(result.get()).isNull();
    }
}
