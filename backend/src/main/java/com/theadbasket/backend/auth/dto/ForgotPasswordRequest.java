package com.theadbasket.backend.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request to start a password reset: the account email the one-time code should be sent to.
 * The endpoint responds the same way whether or not an account exists, so this payload never
 * confirms that an email is registered.
 */
public record ForgotPasswordRequest(

        @NotBlank(message = "Email is required.")
        @Email(message = "Enter a valid email address.")
        @Size(max = 180)
        String email
) {
}
