package com.theadbasket.backend.advertiser.dto;

import java.time.Instant;

import com.theadbasket.backend.advertiser.CampaignBriefMedia;

/**
 * Response representation of a campaign brief media attachment.
 */
public record CampaignMediaResponse(
        Long id,
        Long briefId,
        String category,
        String originalName,
        String contentType,
        long fileSizeBytes,
        boolean isPrivate,
        String url,
        Instant createdAt
) {

    public static CampaignMediaResponse from(CampaignBriefMedia media) {
        Long briefId = media.getBrief() != null ? media.getBrief().getId() : null;
        String url = media.isPrivate()
                ? "/api/advertiser/campaigns/" + briefId + "/media/" + media.getId() + "/raw"
                : "/api/media/" + media.getStorageKey();
        return new CampaignMediaResponse(
                media.getId(),
                briefId,
                media.getCategory().name(),
                media.getOriginalName(),
                media.getContentType(),
                media.getFileSizeBytes(),
                media.isPrivate(),
                url,
                media.getCreatedAt()
        );
    }
}
