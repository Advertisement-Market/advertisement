package com.theadbasket.backend.advertiser.dto;

import java.time.Instant;

import com.theadbasket.backend.advertiser.AdvertiserMedia;

/**
 * Response representation of an advertiser profile media or document asset.
 *
 * <p>Public assets ({@code LOGO}) expose {@code /api/media/<storageKey>}.
 * Private documents ({@code COMPANY_PROFILE}) expose the authenticated download route
 * {@code /api/advertiser/profile/media/<id>/raw}.
 */
public record AdvertiserMediaResponse(
        Long id,
        String category,
        String originalName,
        String contentType,
        long fileSizeBytes,
        boolean isPrivate,
        String url,
        Instant createdAt
) {

    public static AdvertiserMediaResponse from(AdvertiserMedia media) {
        String url = media.isPrivate()
                ? "/api/advertiser/profile/media/" + media.getId() + "/raw"
                : "/api/media/" + media.getStorageKey();
        return new AdvertiserMediaResponse(
                media.getId(),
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
