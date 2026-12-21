package com.theadbasket.backend.advertiser.dto;

import java.util.List;

import org.springframework.data.domain.Page;

public record CampaignPageResponse<T>(
        List<T> content,
        int page,
        int size,
        long totalElements,
        int totalPages
) {

    public static <T> CampaignPageResponse<T> from(Page<T> page) {
        return new CampaignPageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }
}
