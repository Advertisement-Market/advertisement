package com.theadbasket.backend.owner.dto;

import com.theadbasket.backend.owner.OwnerNotificationPreference;

import jakarta.validation.constraints.NotNull;

/**
 * Owner notification preferences, used for both the GET response and the PUT request body.
 *
 * <p>All four flags are boxed {@link Boolean} and {@code @NotNull}: a PUT is a full replacement, so
 * an omitted field is a 400 rather than a silent reset to {@code false}.
 */
public record OwnerNotificationPreferenceDto(
        @NotNull(message = "newQuoteRequests is required.")
        Boolean newQuoteRequests,
        @NotNull(message = "tenderBoardMatches is required.")
        Boolean tenderBoardMatches,
        @NotNull(message = "paymentConfirmations is required.")
        Boolean paymentConfirmations,
        @NotNull(message = "weeklyDigest is required.")
        Boolean weeklyDigest) {

    /** Defaults for an owner with no stored row yet (mirrors the V12 column defaults). */
    public static OwnerNotificationPreferenceDto defaults() {
        return new OwnerNotificationPreferenceDto(true, true, true, false);
    }

    public static OwnerNotificationPreferenceDto from(OwnerNotificationPreference pref) {
        return new OwnerNotificationPreferenceDto(
                pref.isNewQuoteRequests(),
                pref.isTenderBoardMatches(),
                pref.isPaymentConfirmations(),
                pref.isWeeklyDigest());
    }
}
