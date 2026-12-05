package com.theadbasket.backend.email;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;

import com.theadbasket.backend.config.MailProperties;

import jakarta.mail.internet.MimeMessage;

/**
 * Unit tests for {@link SmtpEmailService}: HTML message composition, best-effort failure
 * handling, and the shared recipient-masking helper.
 */
@ExtendWith(MockitoExtension.class)
class SmtpEmailServiceTest {

    @Mock
    private JavaMailSender mailSender;

    private static MimeMessage emptyMessage() {
        // A real, empty MimeMessage the service can populate via MimeMessageHelper.
        return new JavaMailSenderImpl().createMimeMessage();
    }

    private SmtpEmailService service() {
        return new SmtpEmailService(mailSender,
                new MailProperties(true, "no-reply@theadbasket.com", "The AdBasket"));
    }

    @Test
    void sendsHtmlMessageWithExpectedHeaders() throws Exception {
        when(mailSender.createMimeMessage()).thenReturn(emptyMessage());

        service().sendHtmlEmail("jane.doe@example.com", "Welcome", "<p>Hello</p>")
                .get(2, TimeUnit.SECONDS);

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(captor.capture());
        MimeMessage sent = captor.getValue();
        assertThat(sent.getAllRecipients()).hasSize(1);
        assertThat(sent.getAllRecipients()[0].toString()).isEqualTo("jane.doe@example.com");
        assertThat(sent.getSubject()).isEqualTo("Welcome");
        assertThat(sent.getFrom()[0].toString()).contains("no-reply@theadbasket.com");
        // Content-Type header is only synced into the message on saveChanges() (which the
        // mock sender never triggers), so read the body's own type from the DataHandler.
        assertThat(sent.getDataHandler().getContentType()).contains("text/html");
        assertThat(sent.getContent()).isEqualTo("<p>Hello</p>");
    }

    @Test
    void swallowsSendFailureSoCallerIsUnaffected() {
        when(mailSender.createMimeMessage()).thenReturn(emptyMessage());
        doThrow(new MailSendException("SMTP unreachable")).when(mailSender).send(any(MimeMessage.class));

        // Completes normally despite the transport failure.
        assertThatCode(() -> service().sendHtmlEmail("a@b.com", "s", "<p>x</p>").get(2, TimeUnit.SECONDS))
                .doesNotThrowAnyException();
        verify(mailSender).send(any(MimeMessage.class));
    }

    @Test
    void maskEmailHidesTheLocalPart() {
        assertThat(EmailService.maskEmail("jane.doe@example.com")).isEqualTo("j***@example.com");
        assertThat(EmailService.maskEmail("a@b.com")).isEqualTo("a***@b.com");
    }

    @Test
    void maskEmailHandlesMissingOrMalformedInput() {
        assertThat(EmailService.maskEmail(null)).isEqualTo("<none>");
        assertThat(EmailService.maskEmail("   ")).isEqualTo("<none>");
        assertThat(EmailService.maskEmail("no-at-sign")).isEqualTo("***");
        assertThat(EmailService.maskEmail("@nolocal.com")).isEqualTo("***");
    }
}
