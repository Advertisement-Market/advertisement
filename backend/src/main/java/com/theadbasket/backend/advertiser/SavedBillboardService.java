package com.theadbasket.backend.advertiser;

import java.util.Collection;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.billboard.SavedListingLookup;
import com.theadbasket.backend.billboard.dto.MarketplaceBillboardSummary;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.common.web.PageResponse;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardStatus;

/**
 * Advertiser-scoped shortlist service. Implements {@link SavedListingLookup} so the public
 * {@code billboard} package can read saved flags without introducing a package cycle.
 */
@Service
public class SavedBillboardService implements SavedListingLookup {

    private static final Logger log = LoggerFactory.getLogger(SavedBillboardService.class);

    public record SaveResult(MarketplaceBillboardSummary summary, boolean created) {
    }

    private final SavedBillboardRepository savedBillboardRepository;
    private final BillboardListingRepository listingRepository;
    private final String mediaBaseUrl;

    public SavedBillboardService(
            SavedBillboardRepository savedBillboardRepository,
            BillboardListingRepository listingRepository,
            @Value("${app.media.base-url:/api/media}") String mediaBaseUrl) {
        this.savedBillboardRepository = savedBillboardRepository;
        this.listingRepository = listingRepository;
        this.mediaBaseUrl = mediaBaseUrl;
    }

    @Transactional(readOnly = true)
    public PageResponse<MarketplaceBillboardSummary> listSaved(Long userId, Pageable pageable) {
        Page<SavedBillboard> page = savedBillboardRepository
                .findByUserIdAndListingStatusOrderByCreatedAtDesc(userId, BillboardStatus.ACTIVE, pageable);
        Page<MarketplaceBillboardSummary> mapped = page.map(
                sb -> MarketplaceBillboardSummary.from(sb.getListing(), mediaBaseUrl, true));
        return PageResponse.from(mapped);
    }

    @Transactional
    public SaveResult save(Long userId, Long listingId) {
        BillboardListing listing = listingRepository.findByIdAndStatus(listingId, BillboardStatus.ACTIVE)
                .orElseThrow(() -> {
                    log.warn("Rejected save for inactive/missing billboard listingId={} userId={}",
                            listingId, userId);
                    return new ResourceNotFoundException(ErrorCode.BILLBOARD_NOT_FOUND);
                });

        int inserted = savedBillboardRepository.insertIgnoreDuplicate(userId, listingId);
        boolean created = inserted > 0;
        if (created) {
            log.info("Saved billboard listingId={} for userId={}", listingId, userId);
        } else {
            log.debug("Billboard listingId={} was already saved for userId={}", listingId, userId);
        }

        return new SaveResult(MarketplaceBillboardSummary.from(listing, mediaBaseUrl, true), created);
    }

    @Transactional
    public void unsave(Long userId, Long listingId) {
        savedBillboardRepository.deleteByUserIdAndListingId(userId, listingId);
        log.info("Removed saved billboard listingId={} for userId={}", listingId, userId);
    }

    @Override
    @Transactional(readOnly = true)
    public Set<Long> findSavedListingIds(Long userId, Collection<Long> listingIds) {
        if (userId == null || listingIds == null || listingIds.isEmpty()) {
            return Set.of();
        }
        return savedBillboardRepository.findListingIdsByUserIdAndListingIdIn(userId, listingIds);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isSaved(Long userId, Long listingId) {
        if (userId == null || listingId == null) {
            return false;
        }
        return savedBillboardRepository.existsByUserIdAndListingId(userId, listingId);
    }
}
