package com.theadbasket.backend.owner.dto;

/**
 * Real onboarding progress for the signed-in owner, powering the Overview "get started" checklist.
 *
 * <p>Each flag is derived from actual account state (profile, listings, media, availability) rather
 * than static demo values. {@code completedSteps}/{@code totalSteps} are computed server-side so the
 * client can render the progress count and auto-hide the card without re-counting.
 */
public record OwnerOnboardingStatusResponse(
        boolean accountRegistered,
        boolean identityDocsUploaded,
        boolean firstListingAdded,
        boolean photosUploaded,
        boolean availabilityConfigured,
        int completedSteps,
        int totalSteps) {

    public static OwnerOnboardingStatusResponse of(
            boolean accountRegistered,
            boolean identityDocsUploaded,
            boolean firstListingAdded,
            boolean photosUploaded,
            boolean availabilityConfigured) {
        int completed = (accountRegistered ? 1 : 0)
                + (identityDocsUploaded ? 1 : 0)
                + (firstListingAdded ? 1 : 0)
                + (photosUploaded ? 1 : 0)
                + (availabilityConfigured ? 1 : 0);
        return new OwnerOnboardingStatusResponse(
                accountRegistered,
                identityDocsUploaded,
                firstListingAdded,
                photosUploaded,
                availabilityConfigured,
                completed,
                5);
    }
}
