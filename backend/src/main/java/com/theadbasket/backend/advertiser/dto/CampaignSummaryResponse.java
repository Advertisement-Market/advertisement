package com.theadbasket.backend.advertiser.dto;

import java.util.Map;

/**
 * Aggregated campaign brief counts for the authenticated advertiser.
 * {@code attentionCount} equals {@code PENDING_REVIEW + ACTIVE} and drives the sidebar badge.
 */
public record CampaignSummaryResponse(
        long total,
        long attentionCount,
        Map<String, Long> byStatus
) {
}
