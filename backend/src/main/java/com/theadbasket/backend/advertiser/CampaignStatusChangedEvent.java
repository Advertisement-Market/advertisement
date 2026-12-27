package com.theadbasket.backend.advertiser;

/**
 * Domain event published when a campaign brief is submitted or changes status.
 * Handled strictly after commit so notification failures never roll back the campaign mutation.
 */
public record CampaignStatusChangedEvent(
        Long userId,
        Long campaignId,
        String title,
        CampaignStatus previousStatus,
        CampaignStatus newStatus
) {
}
