package com.theadbasket.backend.billboard.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardMedia;
import com.theadbasket.backend.owner.MediaCategory;
import com.theadbasket.backend.owner.dto.BillboardMediaDto;
import com.theadbasket.backend.owner.dto.PricingPackageResponse;

/**
 * Public, unauthenticated view of an ACTIVE billboard listing for the HomePage showcase.
 *
 * <p>Deliberately separate from {@code BillboardListingDto}: it carries only marketing-safe
 * fields. It never exposes the owner (user id, contact details), the street address or PIN code,
 * moderation fields (rejection/suspension reasons), or any media other than the cover photo — so
 * private legal documents (ownership deed, municipal approval) cannot leak through it.
 */
public record PublicShowcaseBillboardDto(
        Long id,
        String name,
        String city,
        String state,
        String landmark,
        String type,
        String typeOther,
        String trafficType,
        String trafficTypeOther,
        BigDecimal widthFt,
        BigDecimal heightFt,
        String footfall,
        BigDecimal startPrice,
        Integer minBookingValue,
        String minBookingUnit,
        Integer minBookingDays,
        String coverPhotoUrl,
        List<PricingPackageResponse> pricingPackages,
        boolean availableToday,
        boolean featured,
        Instant createdAt
) {

    public static PublicShowcaseBillboardDto from(BillboardListing listing, String mediaBaseUrl,
                                                  boolean availableToday) {
        Address addr = listing.getAddress();
        List<PricingPackageResponse> packages = listing.getPricingPackages() != null
                ? listing.getPricingPackages().stream().map(PricingPackageResponse::from).toList()
                : Collections.emptyList();

        return new PublicShowcaseBillboardDto(
                listing.getId(),
                listing.getName(),
                addr != null ? addr.getCity() : null,
                addr != null ? addr.getState() : null,
                addr != null ? addr.getLandmark() : null,
                listing.getType() != null ? listing.getType().name() : null,
                listing.getTypeOther(),
                listing.getTrafficType() != null ? listing.getTrafficType().name() : null,
                listing.getTrafficTypeOther(),
                listing.getWidthFt(),
                listing.getHeightFt(),
                listing.getFootfall(),
                listing.getStartPrice(),
                listing.getMinBookingValue(),
                listing.getMinBookingUnit() != null ? listing.getMinBookingUnit().name() : null,
                listing.getMinBookingDays(),
                coverPhotoUrl(listing, mediaBaseUrl).orElse(null),
                packages,
                availableToday,
                listing.isFeatured(),
                listing.getCreatedAt());
    }

    /**
     * The public cover image: the photo the owner marked as cover, else the first daylight photo.
     * Only public gallery photos are candidates — never videos or private legal documents.
     */
    static Optional<String> coverPhotoUrl(BillboardListing listing, String mediaBaseUrl) {
        List<BillboardMedia> media = listing.getMedia();
        if (media == null || media.isEmpty()) {
            return Optional.empty();
        }
        List<BillboardMedia> publicPhotos = media.stream()
                .filter(PublicShowcaseBillboardDto::isPublicPhoto)
                .toList();
        return publicPhotos.stream()
                .filter(BillboardMedia::isCover)
                .findFirst()
                .or(() -> publicPhotos.stream()
                        .filter(m -> m.getCategory() == MediaCategory.DAY_PHOTO)
                        .findFirst())
                .map(m -> BillboardMediaDto.from(m, mediaBaseUrl, listing.getId()).fileUrl());
    }

    private static boolean isPublicPhoto(BillboardMedia media) {
        MediaCategory category = media.getCategory();
        // A null category is a legacy gallery photo (see MediaCategory#isPublicCategory).
        return category == null || (category.isPublic() && category.isPhoto());
    }
}
