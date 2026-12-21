package com.theadbasket.backend.owner.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardMedia;

/**
 * Payload representing a billboard inventory listing for owners and marketplace views.
 */
public record BillboardListingDto(
        Long id,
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
        Integer minBookingDays,
        String discountNote,
        String status,
        String rejectionReason,
        String suspensionReason,
        boolean featured,
        String coverPhotoUrl,
        List<BillboardMediaDto> media,
        List<PricingPackageResponse> pricingPackages,
        Instant createdAt
) {
    public static BillboardListingDto from(BillboardListing listing) {
        return from(listing, "/api/media");
    }

    public static BillboardListingDto from(BillboardListing listing, String mediaBaseUrl) {
        Address addr = listing.getAddress();
        List<BillboardMedia> mediaList = listing.getMedia();
        List<com.theadbasket.backend.owner.BillboardPricingPackage> pkgList = listing.getPricingPackages();

        List<BillboardMediaDto> mediaDtos = mediaList != null
                ? mediaList.stream().map(m -> BillboardMediaDto.from(m, mediaBaseUrl, listing.getId())).toList()
                : Collections.emptyList();

        List<PricingPackageResponse> pricingPackageDtos = pkgList != null
                ? pkgList.stream().map(PricingPackageResponse::from).toList()
                : Collections.emptyList();

        String coverPhotoUrl = mediaList != null
                ? mediaList.stream()
                        .filter(BillboardMedia::isCover)
                        .findFirst()
                        .map(m -> BillboardMediaDto.from(m, mediaBaseUrl, listing.getId()).fileUrl())
                        .orElse(null)
                : null;

        return new BillboardListingDto(
                listing.getId(),
                listing.getName(),
                addr != null ? addr.getLine1() : null,
                addr != null ? addr.getLine2() : null,
                addr != null ? addr.getLandmark() : null,
                addr != null ? addr.getCity() : null,
                addr != null ? addr.getState() : null,
                addr != null ? addr.getPincode() : null,
                listing.getType() != null ? listing.getType().name() : null,
                listing.getTypeOther(),
                listing.getWidthFt(),
                listing.getHeightFt(),
                listing.getGroundHeightFt(),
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
                listing.getStatus() != null ? listing.getStatus().name() : null,
                listing.getRejectionReason(),
                listing.getSuspensionReason(),
                listing.isFeatured(),
                coverPhotoUrl,
                mediaDtos,
                pricingPackageDtos,
                listing.getCreatedAt()
        );
    }
}
