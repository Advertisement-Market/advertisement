package com.theadbasket.backend.advertiser.dto;

import java.util.List;

import com.theadbasket.backend.billboard.dto.MarketplaceBillboardSummary;

/**
 * Aggregated Overview payload for {@code GET /api/advertiser/dashboard/summary}.
 */
public record AdvertiserDashboardSummaryResponse(
        String companyName,
        boolean profileCompleted,
        CampaignCountsDto campaignCounts,
        long savedBillboardsCount,
        long activeMarketplaceBillboardsCount,
        List<CampaignBriefSummaryResponse> recentCampaigns,
        List<MarketplaceBillboardSummary> recentSavedBillboards
) {

    public record CampaignCountsDto(
            long total,
            long draft,
            long pendingReview,
            long active,
            long scheduled,
            long completed,
            long cancelled
    ) {
    }
}
