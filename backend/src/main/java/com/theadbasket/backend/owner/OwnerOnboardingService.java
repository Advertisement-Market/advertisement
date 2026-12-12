package com.theadbasket.backend.owner;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.availability.AvailabilityBlockType;
import com.theadbasket.backend.availability.BillboardAvailabilityBlockRepository;
import com.theadbasket.backend.owner.dto.OwnerOnboardingStatusResponse;

/**
 * Computes the owner's real onboarding progress for the Overview checklist. Each step reflects actual
 * account state so the dashboard card is accurate and can auto-hide once everything is done.
 */
@Service
public class OwnerOnboardingService {

    private final OwnerProfileRepository ownerProfileRepository;
    private final BillboardListingRepository billboardListingRepository;
    private final BillboardMediaRepository billboardMediaRepository;
    private final BillboardAvailabilityBlockRepository availabilityBlockRepository;

    public OwnerOnboardingService(
            OwnerProfileRepository ownerProfileRepository,
            BillboardListingRepository billboardListingRepository,
            BillboardMediaRepository billboardMediaRepository,
            BillboardAvailabilityBlockRepository availabilityBlockRepository) {
        this.ownerProfileRepository = ownerProfileRepository;
        this.billboardListingRepository = billboardListingRepository;
        this.billboardMediaRepository = billboardMediaRepository;
        this.availabilityBlockRepository = availabilityBlockRepository;
    }

    @Transactional(readOnly = true)
    public OwnerOnboardingStatusResponse getStatus(Long userId) {
        // Account registered: the owner has reached this endpoint, and a profile row confirms the
        // registration wizard completed. Identity docs: a GST number has been captured.
        OwnerProfile profile = ownerProfileRepository.findByUserId(userId).orElse(null);
        boolean accountRegistered = profile != null;
        boolean identityDocsUploaded = profile != null
                && profile.getGstNumber() != null
                && !profile.getGstNumber().isBlank();

        boolean firstListingAdded = billboardListingRepository.countByUserId(userId) > 0;

        // Photos: at least one daytime verification photo across any of the owner's listings.
        boolean photosUploaded = billboardMediaRepository
                .existsByBillboard_User_IdAndCategory(userId, MediaCategory.DAY_PHOTO);

        // Availability: the owner has blocked at least one range on their calendar (owner-set blocks
        // only — advertiser holds and confirmed bookings don't count as the owner configuring it).
        boolean availabilityConfigured = availabilityBlockRepository
                .existsOwnerBlockForUser(userId, AvailabilityBlockType.OWNER_BLOCKED);

        return OwnerOnboardingStatusResponse.of(
                accountRegistered,
                identityDocsUploaded,
                firstListingAdded,
                photosUploaded,
                availabilityConfigured);
    }
}
