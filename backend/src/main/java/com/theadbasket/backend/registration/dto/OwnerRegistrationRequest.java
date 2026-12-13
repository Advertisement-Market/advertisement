package com.theadbasket.backend.registration.dto;

import com.theadbasket.backend.common.validation.SanitizeText;
import com.theadbasket.backend.common.validation.ValidationPatterns;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Full owner registration: account + business + first billboard listing.
 */
public record OwnerRegistrationRequest(
        @SanitizeText
        @NotBlank(message = "First name is required.")
        @Size(max = 80)
        @Pattern(regexp = ValidationPatterns.PERSON_NAME, message = ValidationPatterns.PERSON_NAME_MESSAGE)
        String firstName,
        @SanitizeText
        @NotBlank(message = "Last name is required.")
        @Size(max = 80)
        @Pattern(regexp = ValidationPatterns.PERSON_NAME, message = ValidationPatterns.PERSON_NAME_MESSAGE)
        String lastName,
        @NotBlank(message = "Email is required.")
        @Email(message = "Enter a valid email address.")
        @Size(max = 180)
        String accountEmail,
        @NotBlank(message = "Phone number is required.")
        @Pattern(regexp = ValidationPatterns.PHONE, message = "Enter a valid phone number.")
        String phone,
        // Password — required only for a brand-new (anonymous) account; ignored when an
        // already-signed-in account completes this wizard. Rules/length enforced in the service.
        @Size(max = 72, message = "Password must be at most 72 characters.")
        String password,
        // ── Business ──
        @SanitizeText
        @NotBlank(message = "Company name is required.")
        @Size(max = 150)
        @Pattern(regexp = ValidationPatterns.DISPLAY_NAME, message = ValidationPatterns.DISPLAY_NAME_MESSAGE)
        String companyName,
        @Pattern(regexp = ValidationPatterns.PHONE_DIGITS_OPTIONAL,
                message = ValidationPatterns.PHONE_DIGITS_MESSAGE)
        String companyPhone,
        @SanitizeText
        @Size(max = 60)
        @Pattern(regexp = ValidationPatterns.COMPANY_REG_OPTIONAL, message = ValidationPatterns.COMPANY_REG_MESSAGE)
        String companyRegNumber,
        @Pattern(regexp = ValidationPatterns.GST_OPTIONAL, message = "GST number must be 15 characters.")
        String gstNumber,
        // ──  address ──
        @SanitizeText
        @NotBlank(message = "Address line 1 is required.")
        @Size(max = 300)
        @Pattern(regexp = ValidationPatterns.ADDRESS_LINE, message = ValidationPatterns.ADDRESS_LINE_MESSAGE)
        String addressLine1,
        @SanitizeText
        @Size(max = 300)
        @Pattern(regexp = ValidationPatterns.ADDRESS_LINE_OPTIONAL, message = ValidationPatterns.ADDRESS_LINE_MESSAGE)
        String addressLine2,
        @SanitizeText
        @Size(max = 200)
        @Pattern(regexp = ValidationPatterns.ADDRESS_LINE_OPTIONAL, message = ValidationPatterns.ADDRESS_LINE_MESSAGE)
        String landmark,
        @SanitizeText
        @NotBlank(message = "City is required.")
        @Size(max = 100)
        @Pattern(regexp = ValidationPatterns.CITY_STATE, message = ValidationPatterns.CITY_MESSAGE)
        String city,
        @SanitizeText
        @NotBlank(message = "State is required.")
        @Size(max = 100)
        @Pattern(regexp = ValidationPatterns.CITY_STATE, message = ValidationPatterns.STATE_MESSAGE)
        String state,
        @SanitizeText
        @NotBlank(message = "PIN code is required.")
        @Pattern(regexp = ValidationPatterns.PINCODE, message = ValidationPatterns.PINCODE_MESSAGE)
        String pincode,
        @SanitizeText
        @Size(max = 80)
        String tradeLicenseNo,
        @SanitizeText
        @Size(max = 60)
        String ownershipType,
        @SanitizeText
        @Size(max = 120)
        String regulatoryApprovals,
        // ── First billboard ──
        @NotNull(message = "Billboard details are required.")
        @Valid
        BillboardListingRequest billboard,
        @AssertTrue(message = "You must accept the Terms of Service.")
        boolean acceptedTerms
) {
}
