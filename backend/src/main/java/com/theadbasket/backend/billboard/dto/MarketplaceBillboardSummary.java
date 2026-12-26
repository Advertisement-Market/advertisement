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
 * Paginated marketplace summary of an ACTIVE billboard listing.
 * Excludes owner PII, moderation reasons, and private legal documents.
 */
public record MarketplaceBillboardSummary(
        Long id,
        String name,
        String city,
        String state,
        String pincode,
        String landmark,
        String addressLine1,
        String type,
        String typeOther,
        BigDecimal widthFt,
        BigDecimal heightFt,
        String facing,
        String trafficType,
        String trafficTypeOther,
        String audienceType,
        String audienceTypeOther,
        String footfall,
        BigDecimal startPrice,
        Integer minBookingValue,
        String minBookingUnit,
        Integer minBookingDays,
        String discountNote,
        String coverPhotoUrl,
        List<PricingPackageResponse> pricingPackages,
        boolean saved,
        Instant createdAt
) {

    public static MarketplaceBillboardSummary from(BillboardListing listing, String mediaBaseUrl, boolean saved) {
        Address addr = listing.getAddress();
        List<PricingPackageResponse> packages = listing.getPricingPackages() != null
                ? listing.getPricingPackages().stream().map(PricingPackageResponse::from).toList()
                : Collections.emptyList();

        return new MarketplaceBillboardSummary(
                listing.getId(),
                listing.getName(),
                addr != null ? addr.getCity() : null,
                addr != null ? addr.getState() : null,
                addr != null ? addr.getPincode() : null,
                addr != null ? addr.getLandmark() : null,
                addr != null ? addr.getLine1() : null,
                listing.getType() != null ? listing.getType().name() : null,
                listing.getTypeOther(),
                listing.getWidthFt(),
                listing.getHeightFt(),
                listing.getFacing() != null ? listing.getFacing().name() : null,
                listing.getTrafficType() != null ? listing.getTrafficType().name() : null,
                listing.getTrafficTypeOther(),
                listing.getAudienceType() != null ? listing.getAudienceType().name() : null,
                listing.getAudienceTypeOther(),
                listing.getFootfall(),
                listing.getStartPrice(),
                listing.getMinBookingValue(),
                listing.getMinBookingUnit() != null ? listing.getMinBookingUnit().name() : null,
                listing.getMinBookingDays(),
                listing.getDiscountNote(),
                coverPhotoUrl(listing, mediaBaseUrl).orElse(null),
                packages,
                saved,
                listing.getCreatedAt()
        );
    }

    static Optional<String> coverPhotoUrl(BillboardListing listing, String mediaBaseUrl) {
        List<BillboardMedia> media = listing.getMedia();
        if (media == null || media.isEmpty()) {
            return Optional.empty();
        }
        List<BillboardMedia> publicPhotos = media.stream()
                .filter(MarketplaceBillboardSummary::isPublicPhoto)
                .toList();
        return publicPhotos.stream()
                .filter(BillboardMedia::isCover)
                .findFirst()
                .or(() -> publicPhotos.stream()
                        .filter(m -> m.getCategory() == MediaCategory.DAY_PHOTO)
                        .findFirst())
                .or(() -> publicPhotos.stream().findFirst())
                .map(m -> BillboardMediaDto.from(m, mediaBaseUrl, listing.getId()).fileUrl());
    }

    private static boolean isPublicPhoto(BillboardMedia media) {
        MediaCategory category = media.getCategory();
        return category == null || (category.isPublic() && category.isPhoto());
    }
}
