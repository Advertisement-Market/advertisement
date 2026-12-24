package com.theadbasket.backend.billboard;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.availability.BillboardAvailabilityBlockRepository;
import com.theadbasket.backend.billboard.dto.PublicShowcaseBillboardDto;
import com.theadbasket.backend.config.DateTimeConfig;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardStatus;

/**
 * Read-only public showcase of ACTIVE billboard listings for the HomePage (issue #96).
 *
 * <p>Featured listings (curated by an admin) come first; any remaining slots are filled with the
 * newest ACTIVE listings. Each card reports whether the billboard is free <em>today</em>, where
 * "today" is the current date in IST — the same zone the availability calendar uses.
 */
@Service
public class BillboardShowcaseService {

    private static final Logger log = LoggerFactory.getLogger(BillboardShowcaseService.class);

    static final int DEFAULT_LIMIT = 4;
    static final int MAX_LIMIT = 12;

    private final BillboardListingRepository listingRepository;
    private final BillboardAvailabilityBlockRepository availabilityBlockRepository;
    private final Clock clock;
    private final String mediaBaseUrl;

    public BillboardShowcaseService(
            BillboardListingRepository listingRepository,
            BillboardAvailabilityBlockRepository availabilityBlockRepository,
            Clock clock,
            @Value("${app.media.base-url:/api/media}") String mediaBaseUrl) {
        this.listingRepository = listingRepository;
        this.availabilityBlockRepository = availabilityBlockRepository;
        this.clock = clock;
        this.mediaBaseUrl = mediaBaseUrl;
    }

    /**
     * Up to {@code limit} ACTIVE listings, featured first then newest. The limit is clamped to
     * {@code 1..12} so a public caller can never request an unbounded page.
     */
    @Transactional(readOnly = true)
    public List<PublicShowcaseBillboardDto> getFeaturedListings(int limit) {
        int clamped = clampLimit(limit);
        List<BillboardListing> listings = listingRepository.findShowcaseByStatus(
                BillboardStatus.ACTIVE, PageRequest.of(0, clamped));

        Set<Long> unavailableToday = listings.isEmpty()
                ? Set.of()
                : findUnavailableToday(listings);

        List<PublicShowcaseBillboardDto> result = listings.stream()
                .map(l -> PublicShowcaseBillboardDto.from(
                        l, mediaBaseUrl, !unavailableToday.contains(l.getId())))
                .toList();
        log.debug("Fetched {} featured ACTIVE billboard listings (limit={})", result.size(), clamped);
        return result;
    }

    static int clampLimit(int limit) {
        return Math.max(1, Math.min(limit, MAX_LIMIT));
    }

    private Set<Long> findUnavailableToday(List<BillboardListing> listings) {
        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now, DateTimeConfig.IST_ZONE);
        List<Long> ids = listings.stream().map(BillboardListing::getId).toList();
        return availabilityBlockRepository.findUnavailableListingIdsOnDate(ids, today, now);
    }
}
