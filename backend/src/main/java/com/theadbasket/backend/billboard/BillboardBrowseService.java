package com.theadbasket.backend.billboard;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.billboard.dto.MarketplaceBillboardDetail;
import com.theadbasket.backend.billboard.dto.MarketplaceBillboardSummary;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.common.web.PageResponse;
import com.theadbasket.backend.lov.BillboardType;
import com.theadbasket.backend.lov.LovService;
import com.theadbasket.backend.lov.TrafficType;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardStatus;
import com.theadbasket.backend.owner.OwnerProfile;
import com.theadbasket.backend.owner.OwnerProfileRepository;
import com.theadbasket.backend.user.Role;

/**
 * Read-only public marketplace browse, city lookup, and detail service for ACTIVE billboards.
 * Uses {@link SavedListingLookup} so {@code billboard} never depends on {@code advertiser}.
 */
@Service
public class BillboardBrowseService {

    private static final Logger log = LoggerFactory.getLogger(BillboardBrowseService.class);

    private final BillboardListingRepository listingRepository;
    private final OwnerProfileRepository ownerProfileRepository;
    private final LovService lovService;
    private final Clock clock;
    private final String mediaBaseUrl;
    private final SavedListingLookup savedListingLookup;

    @Autowired
    public BillboardBrowseService(
            BillboardListingRepository listingRepository,
            OwnerProfileRepository ownerProfileRepository,
            LovService lovService,
            Clock clock,
            @Value("${app.media.base-url:/api/media}") String mediaBaseUrl,
            @Autowired(required = false) SavedListingLookup savedListingLookup) {
        this.listingRepository = listingRepository;
        this.ownerProfileRepository = ownerProfileRepository;
        this.lovService = lovService;
        this.clock = clock;
        this.mediaBaseUrl = mediaBaseUrl;
        this.savedListingLookup = savedListingLookup;
    }

    @Transactional(readOnly = true)
    public PageResponse<MarketplaceBillboardSummary> browseActiveBillboards(
            String query,
            String city,
            String typeRaw,
            String trafficTypeRaw,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            LocalDate availableFrom,
            LocalDate availableTo,
            Pageable pageable,
            Long viewerUserId,
            Role viewerRole) {
        BillboardType type = parseBillboardType(typeRaw);
        TrafficType trafficType = parseTrafficType(trafficTypeRaw);
        validatePriceRange(minPrice, maxPrice);
        validateAvailabilityRange(availableFrom, availableTo);

        log.debug("Browsing active billboards city={} type={} page={}",
                city, type, pageable.getPageNumber());

        var spec = BillboardBrowseSpecification.matching(
                query, city, type, trafficType, minPrice, maxPrice, availableFrom, availableTo, clock.instant());
        Page<BillboardListing> page = listingRepository.findAll(spec, pageable);

        Set<Long> savedIds = loadSavedIds(page.getContent(), viewerUserId, viewerRole);
        Page<MarketplaceBillboardSummary> mapped = page.map(
                listing -> MarketplaceBillboardSummary.from(listing, mediaBaseUrl, savedIds.contains(listing.getId())));
        return PageResponse.from(mapped);
    }

    @Transactional(readOnly = true)
    public List<String> getActiveCities() {
        return listingRepository.findDistinctActiveCities();
    }

    @Transactional(readOnly = true)
    public MarketplaceBillboardDetail getActiveBillboardDetail(
            Long id, Long viewerUserId, Role viewerRole) {
        log.debug("Fetching active billboard detail id={}", id);
        BillboardListing listing = listingRepository.findByIdAndStatus(id, BillboardStatus.ACTIVE)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.BILLBOARD_NOT_FOUND));

        OwnerProfile ownerProfile = listing.getUser() != null
                ? ownerProfileRepository.findByUserId(listing.getUser().getId()).orElse(null)
                : null;

        boolean saved = viewerRole == Role.ADVERTISER
                && viewerUserId != null
                && savedListingLookup != null
                && savedListingLookup.isSaved(viewerUserId, id);

        return MarketplaceBillboardDetail.from(listing, ownerProfile, mediaBaseUrl, saved);
    }

    private BillboardType parseBillboardType(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return lovService.parse(BillboardType.class, raw)
                .orElseThrow(() -> new BadRequestException(ErrorCode.INVALID_BILLBOARD_TYPE, raw));
    }

    private TrafficType parseTrafficType(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return lovService.parse(TrafficType.class, raw)
                .orElseThrow(() -> new BadRequestException(ErrorCode.INVALID_TRAFFIC_TYPE, raw));
    }

    private static void validatePriceRange(BigDecimal minPrice, BigDecimal maxPrice) {
        if (minPrice != null && minPrice.signum() < 0) {
            throw new BadRequestException(ErrorCode.INVALID_PRICE_RANGE, "minPrice must be >= 0");
        }
        if (maxPrice != null && maxPrice.signum() < 0) {
            throw new BadRequestException(ErrorCode.INVALID_PRICE_RANGE, "maxPrice must be >= 0");
        }
        if (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0) {
            throw new BadRequestException(ErrorCode.INVALID_PRICE_RANGE, "minPrice cannot exceed maxPrice");
        }
    }

    private static void validateAvailabilityRange(LocalDate from, LocalDate to) {
        if ((from == null) != (to == null)) {
            throw new BadRequestException(
                    ErrorCode.INVALID_AVAILABILITY_FILTER, "Both availableFrom and availableTo are required");
        }
        if (from != null && from.isAfter(to)) {
            throw new BadRequestException(
                    ErrorCode.INVALID_AVAILABILITY_FILTER, "availableFrom cannot be after availableTo");
        }
    }

    private Set<Long> loadSavedIds(List<BillboardListing> listings, Long viewerUserId, Role viewerRole) {
        if (viewerRole != Role.ADVERTISER || viewerUserId == null || savedListingLookup == null || listings.isEmpty()) {
            return Set.of();
        }
        List<Long> ids = listings.stream().map(BillboardListing::getId).toList();
        return savedListingLookup.findSavedListingIds(viewerUserId, ids);
    }
}
