package com.theadbasket.backend.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Completes a password reset: the account email, the 6-digit one-time code delivered by email,
 * and the new password. Password length is enforced by the server policy ({@code app.auth.*}).
 */
public record ResetPasswordRequest(

        @NotBlank(message = "Email is required.")
        @Email(message = "Enter a valid email address.")
        @Size(max = 180)
        String email,

        @NotBlank(message = "Verification code is required.")
        @Pattern(regexp = "^[0-9]{6}$", message = "Enter the 6-digit code.")
        String otp,

        @NotBlank(message = "Password is required.")
        @Size(max = 72, message = "Password must be at most 72 characters.")
        String newPassword
) {
}
