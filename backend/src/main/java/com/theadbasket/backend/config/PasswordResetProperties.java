package com.theadbasket.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Password-reset tunables, bound from {@code app.auth.password-reset.*}.
 *
 * <p><strong>Interim behaviour.</strong> Real reset-code generation, per-account persistence,
 * expiry, and rate limiting are tracked in issue #76. Until that lands, the flow accepts a single
 * fixed {@code fixedCode} (default {@code 123456}) for every account so the end-to-end UX can be
 * exercised. The code is never generated per request and never persisted.
 *
 * @param fixedCode the six-digit code the reset endpoint accepts while the interim flow is in use
 */
@ConfigurationProperties(prefix = "app.auth.password-reset")
public record PasswordResetProperties(
        String fixedCode
) {

    public PasswordResetProperties {
        if (fixedCode == null || fixedCode.isBlank()) {
            fixedCode = "123456";
        }
    }
}
