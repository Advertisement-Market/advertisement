package com.theadbasket.backend.registration.dto;

import java.util.List;

import com.theadbasket.backend.common.util.TextUtil;
import com.theadbasket.backend.common.validation.SanitizeText;
import com.theadbasket.backend.common.validation.ValidationPatterns;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Full advertiser registration: account + company + contact + first campaign
 * brief.
 */
public record AdvertiserRegistrationRequest(
        // Login credentials — required only when registering as a brand-new (anonymous) account;
        // ignored when an already-signed-in account completes this wizard. The service enforces
        // the contextual rules and the configurable password length.
        @Email(message = "Enter a valid email address.")
        @Size(max = 180)
        String accountEmail,
        @Size(max = 72, message = "Password must be at most 72 characters.")
        String password,
        // ── Company ──
        @SanitizeText
        @NotBlank(message = "Company name is required.")
        @Size(max = 150)
        String companyName,
        @SanitizeText
        @NotBlank(message = "Business type is required.")
        @Size(max = 80)
        String businessType,
        @Size(max = 255)
        @Pattern(regexp = ValidationPatterns.WEBSITE_OPTIONAL, message = "Enter a valid URL (https://…).")
        String website,
        @Pattern(regexp = ValidationPatterns.GST_OPTIONAL, message = "GST number must be 15 characters.")
        String gstNumber,
        @Pattern(regexp = ValidationPatterns.PAN_OPTIONAL, message = "PAN must be 10 characters.")
        String panNumber,
        @NotEmpty(message = "Select at least one industry.")
        @Size(max = 20, message = "Select at most 20 industries.")
        List<@NotBlank(message = "Industry cannot be blank.") @Size(max = 80, message = "Industry must be at most 80 characters.") String> industries,
        // ── Primary contact ──
        @SanitizeText
        @NotBlank(message = "First name is required.")
        @Size(max = 80)
        String firstName,
        @SanitizeText
        @Size(max = 80)
        String lastName,
        @SanitizeText
        @NotBlank(message = "Designation is required.")
        @Size(max = 120)
        String contactDesignation,
        @NotBlank(message = "Contact email is required.")
        @Email(message = "Enter a valid email address.")
        @Size(max = 180)
        String contactEmail,
        @NotBlank(message = "Phone number is required.")
        @Pattern(regexp = ValidationPatterns.PHONE, message = "Enter a valid phone number.")
        String contactPhone,
        // ──  address ──
        @SanitizeText
        @NotBlank(message = "Address line 1 is required.")
        @Size(max = 300)
        String addressLine1,
        @SanitizeText
        @Size(max = 300)
        String addressLine2,
        @SanitizeText
        @Size(max = 200)
        String landmark,
        @SanitizeText
        @NotBlank(message = "City is required.")
        @Size(max = 100)
        String city,
        @SanitizeText
        @NotBlank(message = "State is required.")
        @Size(max = 100)
        String state,
        @SanitizeText
        @NotBlank(message = "PIN code is required.")
        @Pattern(regexp = ValidationPatterns.PINCODE, message = ValidationPatterns.PINCODE_MESSAGE)
        String pincode,
        // ── First requirement ──
        @NotNull(message = "Project details are required.")
        @Valid
        CampaignBriefRequest project,
        @AssertTrue(message = "You must accept the Terms & Conditions.")
        boolean acceptedTerms
        ) {
    public AdvertiserRegistrationRequest {
        accountEmail = accountEmail != null ? accountEmail.trim() : null;
        companyName = TextUtil.sanitizeText(companyName);
        businessType = TextUtil.sanitizeText(businessType);
        website = website != null ? website.trim() : null;
        gstNumber = gstNumber != null ? gstNumber.trim() : null;
        panNumber = panNumber != null ? panNumber.trim() : null;
        firstName = TextUtil.sanitizeText(firstName);
        lastName = TextUtil.sanitizeText(lastName);
        contactDesignation = TextUtil.sanitizeText(contactDesignation);
        contactEmail = contactEmail != null ? contactEmail.trim() : null;
        contactPhone = contactPhone != null ? contactPhone.trim() : null;
        addressLine1 = TextUtil.sanitizeText(addressLine1);
        addressLine2 = TextUtil.sanitizeText(addressLine2);
        landmark = TextUtil.sanitizeText(landmark);
        city = TextUtil.sanitizeText(city);
        state = TextUtil.sanitizeText(state);
        pincode = TextUtil.sanitizeText(pincode);
    }
}

