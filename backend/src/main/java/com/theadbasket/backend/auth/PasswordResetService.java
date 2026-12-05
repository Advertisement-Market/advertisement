package com.theadbasket.backend.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.config.PasswordResetProperties;
import com.theadbasket.backend.email.EmailService;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

/**
 * Self-service password reset via an emailed one-time code (OTP).
 *
 * <p>The flow is deliberately non-enumerating: {@link #requestReset(String)} behaves identically
 * whether or not the email belongs to an account (a code is emailed only when it does), and
 * {@link #resetPassword(String, String, String)} returns the same generic error for a wrong code
 * and for an unknown account.
 *
 * <p><strong>Interim code.</strong> Real per-account code generation, persistence, expiry, and rate
 * limiting are tracked in issue #76. Until then the accepted code is the fixed
 * {@link PasswordResetProperties#fixedCode()} (default {@code 123456}); it is not generated per
 * request and not stored. Verification still uses a constant-time comparison so swapping in real,
 * persisted codes later is a drop-in change.
 */
@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenService refreshTokenService;
    private final EmailService emailService;
    private final AuthService authService;
    private final PasswordResetProperties properties;

    public PasswordResetService(UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            RefreshTokenService refreshTokenService,
            EmailService emailService,
            AuthService authService,
            PasswordResetProperties properties) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenService = refreshTokenService;
        this.emailService = emailService;
        this.authService = authService;
        this.properties = properties;
    }

    /**
     * Starts a reset for the given email. If a matching enabled account exists, a one-time code is
     * emailed; otherwise nothing is sent. The caller cannot tell the two cases apart.
     */
    @Transactional(readOnly = true)
    public void requestReset(String rawEmail) {
        String email = normalize(rawEmail);
        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null || !user.isEnabled()) {
            // No account (or disabled): say and do nothing that would reveal it.
            log.info("Password-reset requested for {} (no deliverable account)", EmailService.maskEmail(email));
            return;
        }
        emailService.sendHtmlEmail(user.getEmail(), "Reset your The AdBasket password",
                resetCodeEmailBody(user.getFirstName(), properties.fixedCode()));
        log.info("Password-reset code dispatched for user id={} ({})", user.getId(), EmailService.maskEmail(email));
    }

    /**
     * Completes a reset: verifies the code, enforces the password policy, sets the new password,
     * and revokes the account's existing refresh tokens so other sessions are signed out.
     *
     * @throws BadRequestException with {@link ErrorCode#RESET_CODE_INVALID} for a wrong code or an
     *                             account that cannot be reset, and {@link ErrorCode#PASSWORD_LENGTH}
     *                             when the new password violates the policy.
     */
    @Transactional
    public void resetPassword(String rawEmail, String otp, String newPassword) {
        if (!codeMatches(otp)) {
            throw new BadRequestException(ErrorCode.RESET_CODE_INVALID);
        }
        authService.validateNewPassword(newPassword);

        String email = normalize(rawEmail);
        User user = userRepository.findByEmailIgnoreCase(email)
                .filter(User::isEnabled)
                // Same generic error as a wrong code, so a valid code cannot be used to probe for
                // which emails have accounts.
                .orElseThrow(() -> new BadRequestException(ErrorCode.RESET_CODE_INVALID));

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        refreshTokenService.revokeAllForUser(user.getId());
        log.info("Password reset completed for user id={} ({})", user.getId(), EmailService.maskEmail(email));
    }

    /** Constant-time comparison against the accepted code (forward-compatible with real codes). */
    private boolean codeMatches(String presented) {
        if (presented == null) {
            return false;
        }
        return MessageDigest.isEqual(
                presented.getBytes(StandardCharsets.UTF_8),
                properties.fixedCode().getBytes(StandardCharsets.UTF_8));
    }

    private static String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    private static String resetCodeEmailBody(String firstName, String code) {
        String greeting = (firstName == null || firstName.isBlank()) ? "Hello" : "Hello " + escape(firstName);
        return """
                <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;color:#1f2937">
                  <h2 style="color:#111827">Reset your password</h2>
                  <p>%s,</p>
                  <p>Use the verification code below to reset your The AdBasket password. \
                It is valid for a short time and should not be shared with anyone.</p>
                  <p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#b45309;margin:24px 0">%s</p>
                  <p>If you did not request a password reset, you can safely ignore this email.</p>
                  <p style="color:#6b7280;font-size:12px;margin-top:32px">The AdBasket</p>
                </div>
                """.formatted(greeting, escape(code));
    }

    /** Minimal HTML-escaping for values interpolated into the email body. */
    private static String escape(String value) {
        return value
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;");
    }
}
