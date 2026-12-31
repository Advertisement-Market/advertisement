package com.theadbasket.backend.dev;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.advertiser.CampaignBrief;
import com.theadbasket.backend.advertiser.CampaignBriefRepository;
import com.theadbasket.backend.advertiser.CampaignStatus;
import com.theadbasket.backend.advertiser.CampaignStatusChangedEvent;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardMediaRepository;
import com.theadbasket.backend.owner.BillboardStatus;
import com.theadbasket.backend.owner.MediaCategory;

/**
 * TEMPORARY dev-only review shortcut for flipping billboard listing and campaign brief statuses
 * while no Admin Panel exists.
 *
 * <p>Double-gated by {@code @Profile("dev")} and {@code app.dev-review.enabled=true}
 * (defaults to {@code false}; opt in via {@code DEV_REVIEW_ENABLED=true}). Delete this
 * package when the real Admin Panel ships.
 */
@Profile("dev")
@RestController
@RequestMapping("/api/dev/review")
@ConditionalOnProperty(name = "app.dev-review.enabled", havingValue = "true", matchIfMissing = false)
public class DevReviewController {

    private static final Logger log = LoggerFactory.getLogger(DevReviewController.class);

    public record DevBillboardRow(
            Long id,
            String name,
            String city,
            BillboardStatus status,
            boolean featured,
            String rejectionReason,
            String suspensionReason,
            Instant createdAt
    ) {
        static DevBillboardRow from(BillboardListing b) {
            return new DevBillboardRow(
                    b.getId(),
                    b.getName(),
                    b.getAddress() != null ? b.getAddress().getCity() : null,
                    b.getStatus(),
                    b.isFeatured(),
                    b.getRejectionReason(),
                    b.getSuspensionReason(),
                    b.getCreatedAt()
            );
        }
    }

    public record DevBillboardUpdateRequest(
            BillboardStatus status,
            String reason,
            Boolean featured
    ) {
    }

    public record DevCampaignRow(
            Long id,
            String title,
            CampaignStatus status,
            Instant createdAt
    ) {
        static DevCampaignRow from(CampaignBrief c) {
            return new DevCampaignRow(
                    c.getId(),
                    c.getTitle(),
                    c.getStatus(),
                    c.getCreatedAt()
            );
        }
    }

    public record DevCampaignUpdateRequest(CampaignStatus status) {
    }

    private final BillboardListingRepository billboardRepository;
    private final BillboardMediaRepository billboardMediaRepository;
    private final CampaignBriefRepository campaignRepository;
    private final ApplicationEventPublisher eventPublisher;

    public DevReviewController(
            BillboardListingRepository billboardRepository,
            BillboardMediaRepository billboardMediaRepository,
            CampaignBriefRepository campaignRepository) {
        this(billboardRepository, billboardMediaRepository, campaignRepository, null);
    }

    @Autowired
    public DevReviewController(
            BillboardListingRepository billboardRepository,
            BillboardMediaRepository billboardMediaRepository,
            CampaignBriefRepository campaignRepository,
            ApplicationEventPublisher eventPublisher) {
        this.billboardRepository = billboardRepository;
        this.billboardMediaRepository = billboardMediaRepository;
        this.campaignRepository = campaignRepository;
        this.eventPublisher = eventPublisher;
    }

    @GetMapping("/billboards")
    @Transactional(readOnly = true)
    public List<DevBillboardRow> listBillboards(
            @RequestParam(required = false) BillboardStatus status) {
        List<BillboardListing> rows = status != null
                ? billboardRepository.findByStatusOrderByCreatedAtDesc(status)
                : billboardRepository.findAll().stream()
                        .sorted(Comparator.comparing(
                                BillboardListing::getCreatedAt,
                                Comparator.nullsLast(Comparator.reverseOrder())))
                        .toList();
        return rows.stream().map(DevBillboardRow::from).toList();
    }

    @PatchMapping("/billboards/{id}")
    @Transactional
    public DevBillboardRow updateBillboard(
            @PathVariable Long id,
            @RequestBody DevBillboardUpdateRequest req) {
        if (req == null || (req.status() == null && req.featured() == null)) {
            throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
        }

        BillboardListing listing = billboardRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.BILLBOARD_NOT_FOUND));

        BillboardStatus prevStatus = listing.getStatus();

        // Apply status BEFORE featured so leaving ACTIVE auto-clears featured cleanly.
        if (req.status() != null) {
            BillboardStatus next = req.status();
            String trimmedReason = req.reason() != null ? req.reason().trim() : "";

            if (next == BillboardStatus.REJECTED) {
                if (trimmedReason.isEmpty()) {
                    throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
                }
                listing.setRejectionReason(trimmedReason);
                listing.setSuspensionReason(null);
            } else if (next == BillboardStatus.SUSPENDED) {
                if (trimmedReason.isEmpty()) {
                    throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
                }
                listing.setSuspensionReason(trimmedReason);
                listing.setRejectionReason(null);
            } else if (next == BillboardStatus.ACTIVE) {
                if (listing.getStartPrice() == null || listing.getAddress() == null) {
                    throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
                }
                long dayPhotos = billboardMediaRepository
                        .countByBillboardIdAndCategory(id, MediaCategory.DAY_PHOTO);
                if (dayPhotos < MediaCategory.DAY_PHOTO.getMinCount()) {
                    throw new BadRequestException(ErrorCode.MINIMUM_DAY_PHOTOS_REQUIRED);
                }
                listing.setRejectionReason(null);
                listing.setSuspensionReason(null);
            } else if (next == BillboardStatus.DRAFT) {
                listing.setRejectionReason(null);
                listing.setSuspensionReason(null);
            }

            listing.setStatus(next);
        }

        if (req.featured() != null) {
            if (req.featured() && listing.getStatus() != BillboardStatus.ACTIVE) {
                throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
            }
            listing.setFeatured(req.featured());
        }

        BillboardListing saved = billboardRepository.saveAndFlush(listing);
        log.warn("[DEV-REVIEW] Changed billboard id={} status {} -> {} featured={}",
                id, prevStatus, saved.getStatus(), saved.isFeatured());
        return DevBillboardRow.from(saved);
    }

    @GetMapping("/campaigns")
    @Transactional(readOnly = true)
    public List<DevCampaignRow> listCampaigns(
            @RequestParam(required = false) CampaignStatus status) {
        return campaignRepository.findAll().stream()
                .filter(c -> status == null || c.getStatus() == status)
                .sorted(Comparator.comparing(
                        CampaignBrief::getCreatedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .map(DevCampaignRow::from)
                .toList();
    }

    @PatchMapping("/campaigns/{id}")
    @Transactional
    public DevCampaignRow updateCampaign(
            @PathVariable Long id,
            @RequestBody DevCampaignUpdateRequest req) {
        if (req == null || req.status() == null) {
            throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
        }

        CampaignBrief brief = campaignRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.CAMPAIGN_NOT_FOUND));

        CampaignStatus prevStatus = brief.getStatus();
        brief.setStatus(req.status());
        brief.touchUpdatedAt();
        CampaignBrief saved = campaignRepository.saveAndFlush(brief);
        log.warn("[DEV-REVIEW] Changed campaign id={} status {} -> {}",
                id, prevStatus, saved.getStatus());
        if (prevStatus != saved.getStatus() && saved.getUser() != null && eventPublisher != null) {
            eventPublisher.publishEvent(new CampaignStatusChangedEvent(
                    saved.getUser().getId(),
                    saved.getId(),
                    saved.getTitle(),
                    prevStatus,
                    saved.getStatus()
            ));
        }
        return DevCampaignRow.from(saved);
    }
}
