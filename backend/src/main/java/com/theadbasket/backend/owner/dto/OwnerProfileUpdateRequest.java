package com.theadbasket.backend.owner.dto;

import com.theadbasket.backend.common.validation.SanitizeText;
import com.theadbasket.backend.common.validation.ValidationPatterns;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Partial (PATCH) update of an owner's editable profile fields.
 *
 * <p>Every field is optional with <em>null = keep existing</em> semantics. Fields backed by
 * NOT NULL columns ({@code firstName}, {@code companyName}, {@code addressLine1}, {@code city},
 * {@code state}, {@code pincode}) must not be blank when present — the service rejects a blank
 * value with a 400 field error rather than nulling the column. {@code email} and {@code gstNumber}
 * are intentionally absent: they are guarded/read-only and cannot be mutated here.
 */
public record OwnerProfileUpdateRequest(
        @SanitizeText
        @Size(max = 80, message = "First name must be at most 80 characters.")
        @Pattern(regexp = ValidationPatterns.PERSON_NAME, message = ValidationPatterns.PERSON_NAME_MESSAGE)
        String firstName,
        @SanitizeText
        @Size(max = 80, message = "Last name must be at most 80 characters.")
        @Pattern(regexp = ValidationPatterns.PERSON_NAME, message = ValidationPatterns.PERSON_NAME_MESSAGE)
        String lastName,
        @Pattern(regexp = ValidationPatterns.PHONE_OPTIONAL, message = "Enter a valid phone number.")
        String phone,
        @SanitizeText
        @Size(max = 150, message = "Company name must be at most 150 characters.")
        @Pattern(regexp = ValidationPatterns.DISPLAY_NAME, message = ValidationPatterns.DISPLAY_NAME_MESSAGE)
        String companyName,
        @Pattern(regexp = ValidationPatterns.PHONE_DIGITS_OPTIONAL,
                message = ValidationPatterns.PHONE_DIGITS_MESSAGE)
        String companyPhone,
        @SanitizeText
        @Size(max = 60, message = "Company registration number must be at most 60 characters.")
        @Pattern(regexp = ValidationPatterns.COMPANY_REG_OPTIONAL, message = ValidationPatterns.COMPANY_REG_MESSAGE)
        String companyRegNumber,
        @SanitizeText
        @Size(max = 300, message = "Address line 1 must be at most 300 characters.")
        @Pattern(regexp = ValidationPatterns.ADDRESS_LINE, message = ValidationPatterns.ADDRESS_LINE_MESSAGE)
        String addressLine1,
        @SanitizeText
        @Size(max = 300, message = "Address line 2 must be at most 300 characters.")
        @Pattern(regexp = ValidationPatterns.ADDRESS_LINE_OPTIONAL, message = ValidationPatterns.ADDRESS_LINE_MESSAGE)
        String addressLine2,
        @SanitizeText
        @Size(max = 200, message = "Landmark must be at most 200 characters.")
        @Pattern(regexp = ValidationPatterns.ADDRESS_LINE_OPTIONAL, message = ValidationPatterns.ADDRESS_LINE_MESSAGE)
        String landmark,
        @SanitizeText
        @Size(max = 100, message = "City must be at most 100 characters.")
        @Pattern(regexp = ValidationPatterns.CITY_STATE, message = ValidationPatterns.CITY_MESSAGE)
        String city,
        @SanitizeText
        @Size(max = 100, message = "State must be at most 100 characters.")
        @Pattern(regexp = ValidationPatterns.CITY_STATE, message = ValidationPatterns.STATE_MESSAGE)
        String state,
        @Pattern(regexp = ValidationPatterns.PINCODE, message = ValidationPatterns.PINCODE_MESSAGE)
        String pincode) {
}
