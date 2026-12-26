package com.theadbasket.backend.billboard.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.MediaCategory;
import com.theadbasket.backend.owner.OwnerProfile;
import com.theadbasket.backend.owner.dto.BillboardMediaDto;
import com.theadbasket.backend.owner.dto.PricingPackageResponse;

/**
 * Full public marketplace detail view for an ACTIVE billboard listing.
 * Strictly filters out private legal documents ({@code OWNERSHIP_DOC}, {@code APPROVAL_DOC})
 * and owner PII (only {@code companyName} is exposed).
 */
public record MarketplaceBillboardDetail(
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
        String coverPhotoUrl,
        List<BillboardMediaDto> media,
        List<PricingPackageResponse> pricingPackages,
        MarketplaceOwnerSummary owner,
        boolean saved,
        Instant createdAt
) {

    public static MarketplaceBillboardDetail from(
            BillboardListing listing,
            OwnerProfile ownerProfile,
            String mediaBaseUrl,
            boolean saved) {
        Address addr = listing.getAddress();
        List<BillboardMediaDto> publicMedia = listing.getMedia() != null
                ? listing.getMedia().stream()
                        .filter(m -> MediaCategory.isPublicCategory(m.getCategory()))
                        .map(m -> BillboardMediaDto.from(m, mediaBaseUrl, listing.getId()))
                        .toList()
                : Collections.emptyList();

        List<PricingPackageResponse> packages = listing.getPricingPackages() != null
                ? listing.getPricingPackages().stream().map(PricingPackageResponse::from).toList()
                : Collections.emptyList();

        MarketplaceOwnerSummary owner = ownerProfile != null && ownerProfile.getCompanyName() != null
                ? new MarketplaceOwnerSummary(ownerProfile.getCompanyName())
                : null;

        return new MarketplaceBillboardDetail(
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
                MarketplaceBillboardSummary.coverPhotoUrl(listing, mediaBaseUrl).orElse(null),
                publicMedia,
                packages,
                owner,
                saved,
                listing.getCreatedAt()
        );
    }
}
