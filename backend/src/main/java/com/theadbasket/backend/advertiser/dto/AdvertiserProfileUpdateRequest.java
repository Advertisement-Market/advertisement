package com.theadbasket.backend.advertiser.dto;

import java.util.List;

import com.theadbasket.backend.common.util.TextUtil;
import com.theadbasket.backend.common.validation.SanitizeText;
import com.theadbasket.backend.common.validation.ValidationPatterns;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Full (PUT) update payload for an advertiser's profile.
 *
 * <p>Pattern-validated fields ({@code phone}, {@code website}, {@code gstNumber},
 * {@code panNumber}, {@code contactEmail}) are trimmed in the compact constructor without
 * HTML stripping so malformed inputs fail Bean Validation rather than being silently altered.
 */
public record AdvertiserProfileUpdateRequest(
        @SanitizeText
        @NotBlank(message = "First name is required.")
        @Size(max = 80, message = "First name must be at most 80 characters.")
        String firstName,

        @SanitizeText
        @Size(max = 80, message = "Last name must be at most 80 characters.")
        String lastName,

        @NotBlank(message = "Phone number is required.")
        @Pattern(regexp = ValidationPatterns.PHONE, message = "Enter a valid phone number.")
        String phone,

        @SanitizeText
        @NotBlank(message = "Company name is required.")
        @Size(max = 150, message = "Company name must be at most 150 characters.")
        String companyName,

        @SanitizeText
        @NotBlank(message = "Business type is required.")
        @Size(max = 80, message = "Business type must be at most 80 characters.")
        String businessType,

        @Size(max = 255, message = "Website must be at most 255 characters.")
        @Pattern(regexp = ValidationPatterns.WEBSITE_OPTIONAL, message = "Enter a valid URL (https://…).")
        String website,

        @Pattern(regexp = ValidationPatterns.GST_OPTIONAL, message = "Enter a valid 15-character GSTIN.")
        String gstNumber,

        @Pattern(regexp = ValidationPatterns.PAN_OPTIONAL, message = "Enter a valid PAN (e.g. AAAAA0000A).")
        String panNumber,

        @SanitizeText
        @NotBlank(message = "Contact designation is required.")
        @Size(max = 120, message = "Contact designation must be at most 120 characters.")
        String contactDesignation,

        @NotBlank(message = "Contact email is required.")
        @Email(message = "Enter a valid email address.")
        @Size(max = 180, message = "Contact email must be at most 180 characters.")
        String contactEmail,

        @NotEmpty(message = "Select at least one industry.")
        @Size(max = 20, message = "Select at most 20 industries.")
        List<@NotBlank(message = "Industry cannot be blank.") @Size(max = 80, message = "Industry must be at most 80 characters.") String> industries,

        @SanitizeText
        @NotBlank(message = "Address line 1 is required.")
        @Size(max = 300, message = "Address line 1 must be at most 300 characters.")
        String addressLine1,

        @SanitizeText
        @Size(max = 300, message = "Address line 2 must be at most 300 characters.")
        String addressLine2,

        @SanitizeText
        @Size(max = 200, message = "Landmark must be at most 200 characters.")
        String landmark,

        @SanitizeText
        @NotBlank(message = "City is required.")
        @Size(max = 100, message = "City must be at most 100 characters.")
        String city,

        @SanitizeText
        @NotBlank(message = "State is required.")
        @Size(max = 100, message = "State must be at most 100 characters.")
        String state,

        @SanitizeText
        @NotBlank(message = "PIN code is required.")
        @Pattern(regexp = ValidationPatterns.PINCODE, message = ValidationPatterns.PINCODE_MESSAGE)
        String pincode) {

    public AdvertiserProfileUpdateRequest {
        firstName = TextUtil.sanitizeText(firstName);
        lastName = TextUtil.sanitizeText(lastName);
        phone = phone != null ? phone.trim() : null;
        companyName = TextUtil.sanitizeText(companyName);
        businessType = TextUtil.sanitizeText(businessType);
        website = website != null ? website.trim() : null;
        gstNumber = gstNumber != null ? gstNumber.trim() : null;
        panNumber = panNumber != null ? panNumber.trim() : null;
        contactDesignation = TextUtil.sanitizeText(contactDesignation);
        contactEmail = contactEmail != null ? contactEmail.trim() : null;
        addressLine1 = TextUtil.sanitizeText(addressLine1);
        addressLine2 = TextUtil.sanitizeText(addressLine2);
        landmark = TextUtil.sanitizeText(landmark);
        city = TextUtil.sanitizeText(city);
        state = TextUtil.sanitizeText(state);
        pincode = TextUtil.sanitizeText(pincode);
    }
}
