package com.theadbasket.backend.advertiser;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.advertiser.dto.AdvertiserDashboardSummaryResponse;
import com.theadbasket.backend.advertiser.dto.AdvertiserDashboardSummaryResponse.CampaignCountsDto;
import com.theadbasket.backend.advertiser.dto.CampaignBriefSummaryResponse;
import com.theadbasket.backend.billboard.dto.MarketplaceBillboardSummary;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardStatus;

/**
 * Aggregates live Overview metrics and recent items for an authenticated advertiser.
 */
@Service
public class AdvertiserDashboardService {

    private static final Logger log = LoggerFactory.getLogger(AdvertiserDashboardService.class);
    private static final int RECENT_LIMIT = 3;

    private final AdvertiserProfileRepository profileRepository;
    private final CampaignBriefRepository campaignBriefRepository;
    private final SavedBillboardRepository savedBillboardRepository;
    private final BillboardListingRepository billboardListingRepository;
    private final String mediaBaseUrl;

    public AdvertiserDashboardService(
            AdvertiserProfileRepository profileRepository,
            CampaignBriefRepository campaignBriefRepository,
            SavedBillboardRepository savedBillboardRepository,
            BillboardListingRepository billboardListingRepository,
            @Value("${app.media.base-url:/api/media}") String mediaBaseUrl) {
        this.profileRepository = profileRepository;
        this.campaignBriefRepository = campaignBriefRepository;
        this.savedBillboardRepository = savedBillboardRepository;
        this.billboardListingRepository = billboardListingRepository;
        this.mediaBaseUrl = mediaBaseUrl;
    }

    @Transactional(readOnly = true)
    public AdvertiserDashboardSummaryResponse getSummary(Long userId) {
        log.debug("Building advertiser dashboard summary for user id={}", userId);

        Optional<AdvertiserProfile> profileOpt = profileRepository.findByUserId(userId);
        String companyName = null;
        boolean profileCompleted = false;
        if (profileOpt.isPresent()) {
            AdvertiserProfile profile = profileOpt.get();
            companyName = profile.getCompanyName();
            profileCompleted = isProfileComplete(profile);
        } else {
            log.warn("Advertiser profile missing while building dashboard summary for user id={}", userId);
        }

        CampaignCountsDto campaignCounts = buildCampaignCounts(userId);
        long savedCount = savedBillboardRepository.countByUserIdAndListingStatus(userId, BillboardStatus.ACTIVE);
        long activeMarketplaceCount = billboardListingRepository.countByStatus(BillboardStatus.ACTIVE);

        List<CampaignBriefSummaryResponse> recentCampaigns = campaignBriefRepository
                .findRecentForOverview(userId, PageRequest.of(0, RECENT_LIMIT))
                .stream()
                .map(CampaignBriefSummaryResponse::from)
                .toList();

        List<MarketplaceBillboardSummary> recentSaved = savedBillboardRepository
                .findByUserIdAndListingStatusOrderByCreatedAtDesc(
                        userId, BillboardStatus.ACTIVE, PageRequest.of(0, RECENT_LIMIT))
                .getContent()
                .stream()
                .map(sb -> MarketplaceBillboardSummary.from(sb.getListing(), mediaBaseUrl, true))
                .toList();

        return new AdvertiserDashboardSummaryResponse(
                companyName,
                profileCompleted,
                campaignCounts,
                savedCount,
                activeMarketplaceCount,
                recentCampaigns,
                recentSaved
        );
    }

    private CampaignCountsDto buildCampaignCounts(Long userId) {
        Map<CampaignStatus, Long> counts = new EnumMap<>(CampaignStatus.class);
        for (CampaignStatus status : CampaignStatus.values()) {
            counts.put(status, 0L);
        }
        long total = 0L;
        for (CampaignBriefRepository.StatusCount row : campaignBriefRepository.countByUserIdGroupedByStatus(userId)) {
            counts.put(row.getStatus(), row.getTotal());
            total += row.getTotal();
        }
        return new CampaignCountsDto(
                total,
                counts.get(CampaignStatus.DRAFT),
                counts.get(CampaignStatus.PENDING_REVIEW),
                counts.get(CampaignStatus.ACTIVE),
                counts.get(CampaignStatus.SCHEDULED),
                counts.get(CampaignStatus.COMPLETED),
                counts.get(CampaignStatus.CANCELLED)
        );
    }

    static boolean isProfileComplete(AdvertiserProfile profile) {
        if (profile == null) {
            return false;
        }
        Address addr = profile.getAddress();
        boolean addressComplete = addr != null
                && notBlank(addr.getCity())
                && notBlank(addr.getState())
                && notBlank(addr.getPincode());
        boolean hasIndustries = profile.getIndustries() != null && !profile.getIndustries().isEmpty();
        return notBlank(profile.getCompanyName())
                && notBlank(profile.getBusinessType())
                && notBlank(profile.getContactDesignation())
                && notBlank(profile.getContactEmail())
                && hasIndustries
                && addressComplete;
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }
}
