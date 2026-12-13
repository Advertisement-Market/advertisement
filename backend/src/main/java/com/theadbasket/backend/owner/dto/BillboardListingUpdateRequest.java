package com.theadbasket.backend.owner.dto;

import java.math.BigDecimal;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.theadbasket.backend.common.validation.SanitizeText;
import com.theadbasket.backend.common.validation.ValidationPatterns;
import com.theadbasket.backend.lov.BookingDurationUnit;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/**
 * Request payload for partial updates (PATCH) to an existing billboard listing.
 *
 * <p>Null/omitted fields are ignored (retaining their existing entity values).
 * Non-null fields must satisfy domain constraints; blank strings on non-nullable
 * fields fail bean validation with {@code 400 Bad Request}.
 */
public record BillboardListingUpdateRequest(
        @SanitizeText
        @Size(max = 150)
        @Pattern(regexp = ValidationPatterns.DISPLAY_NAME_REQUIRED, message = ValidationPatterns.DISPLAY_NAME_MESSAGE)
        String name,

        // ── Address fields ──
        @SanitizeText
        @Size(max = 300)
        @Pattern(regexp = ValidationPatterns.ADDRESS_LINE_REQUIRED, message = ValidationPatterns.ADDRESS_LINE_MESSAGE)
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
        @Size(max = 100)
        @Pattern(regexp = ValidationPatterns.CITY_STATE_REQUIRED, message = ValidationPatterns.CITY_MESSAGE)
        String city,

        @SanitizeText
        @Size(max = 100)
        @Pattern(regexp = ValidationPatterns.CITY_STATE_REQUIRED, message = ValidationPatterns.STATE_MESSAGE)
        String state,

        @SanitizeText
        @Pattern(regexp = ValidationPatterns.PINCODE, message = ValidationPatterns.PINCODE_MESSAGE)
        String pincode,

        @SanitizeText
        @Size(max = 60)
        @Pattern(regexp = "^(?!\\s*$).+", message = "Billboard type cannot be blank.")
        String type,

        @SanitizeText
        @Size(max = 120)
        String typeOther,

        @DecimalMin(value = "1", message = "Width must be at least 1 ft.")
        @DecimalMax(value = "200", message = "Width cannot exceed 200 ft.")
        @Digits(integer = 6, fraction = 2, message = "Width must have at most 6 integer digits and 2 decimal places.")
        BigDecimal widthFt,

        @DecimalMin(value = "1", message = "Height must be at least 1 ft.")
        @DecimalMax(value = "100", message = "Height cannot exceed 100 ft.")
        @Digits(integer = 6, fraction = 2, message = "Height must have at most 6 integer digits and 2 decimal places.")
        BigDecimal heightFt,

        @PositiveOrZero(message = "Ground height cannot be negative.")
        @DecimalMax(value = "300", message = "Ground height must be at most 300 ft.")
        @Digits(integer = 3, fraction = 2, message = "Ground height must have at most 3 integer digits and 2 decimal places.")
        BigDecimal groundHeightFt,

        Boolean clearGroundHeight,

        @SanitizeText
        @Size(max = 60)
        @Pattern(regexp = "^(?!\\s*$).+", message = "Facing direction cannot be blank.")
        String facing,

        @SanitizeText
        @Size(max = 80)
        @Pattern(regexp = "^(?!\\s*$).+", message = "Traffic type cannot be blank.")
        String trafficType,

        @SanitizeText
        @Size(max = 120)
        String trafficTypeOther,

        @SanitizeText
        @Size(max = 120)
        @Pattern(regexp = "^(?!\\s*$).+", message = "Audience type cannot be blank.")
        String audienceType,

        @SanitizeText
        @Size(max = 120)
        String audienceTypeOther,

        @SanitizeText
        @Size(max = 60)
        @Pattern(regexp = ValidationPatterns.FOOTFALL_OPTIONAL, message = ValidationPatterns.FOOTFALL_MESSAGE)
        String footfall,

        @Positive(message = "Starting price must be positive.")
        @Digits(integer = 12, fraction = 2, message = "Starting price must have at most 12 integer digits and 2 decimal places.")
        BigDecimal startPrice,

        @Positive(message = "Minimum booking duration must be a positive number.")
        @Max(value = BookingDurationUnit.MAX_VALUE, message = "Minimum booking duration is too large.")
        Integer minBookingValue,

        @SanitizeText
        @Size(max = 20)
        @Pattern(regexp = "^(?!\\s*$).+", message = "Minimum booking duration unit cannot be blank.")
        String minBookingUnit,

        @SanitizeText
        @Size(max = 500)
        String discountNote,

        @Size(max = 10, message = "Cannot specify more than 10 pricing packages.")
        List<@NotNull(message = "Pricing package entry is required.") @Valid PricingPackageRequest> pricingPackages
) {
    /** Backward-compatible constructor for clients and tests omitting pricingPackages. */
    public BillboardListingUpdateRequest(
            String name,
            String addressLine1,
            String addressLine2,
            String landmark,
            String city,
            String state,
            String pincode,
            String type,
            String typeOther,
            BigDecimal widthFt,
            BigDecimal heightFt,
            BigDecimal groundHeightFt,
            Boolean clearGroundHeight,
            String facing,
            String trafficType,
            String trafficTypeOther,
            String audienceType,
            String audienceTypeOther,
            String footfall,
            BigDecimal startPrice,
            Integer minBookingValue,
            String minBookingUnit,
            String discountNote
    ) {
        this(name, addressLine1, addressLine2, landmark, city, state, pincode,
             type, typeOther, widthFt, heightFt, groundHeightFt, clearGroundHeight,
             facing, trafficType, trafficTypeOther, audienceType, audienceTypeOther,
             footfall, startPrice, minBookingValue, minBookingUnit, discountNote, null);
    }

    /** Backward-compatible constructor for clients and tests omitting clearGroundHeight and pricingPackages. */
    public BillboardListingUpdateRequest(
            String name,
            String addressLine1,
            String addressLine2,
            String landmark,
            String city,
            String state,
            String pincode,
            String type,
            String typeOther,
            BigDecimal widthFt,
            BigDecimal heightFt,
            BigDecimal groundHeightFt,
            String facing,
            String trafficType,
            String trafficTypeOther,
            String audienceType,
            String audienceTypeOther,
            String footfall,
            BigDecimal startPrice,
            Integer minBookingValue,
            String minBookingUnit,
            String discountNote
    ) {
        this(name, addressLine1, addressLine2, landmark, city, state, pincode,
             type, typeOther, widthFt, heightFt, groundHeightFt, null,
             facing, trafficType, trafficTypeOther, audienceType, audienceTypeOther,
             footfall, startPrice, minBookingValue, minBookingUnit, discountNote, null);
    }

    @JsonIgnore
    @AssertTrue(message = "Ground height cannot be set and cleared in the same request.")
    public boolean isGroundHeightConsistent() {
        return !Boolean.TRUE.equals(clearGroundHeight) || groundHeightFt == null;
    }
}

