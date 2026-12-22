package com.theadbasket.backend.advertiser.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import com.theadbasket.backend.advertiser.CampaignBrief;

/**
 * Detailed campaign brief response returned by single-item and mutating endpoints.
 * Includes {@code agencyPreferences} and optimistic-locking {@code version}.
 */
public record CampaignBriefResponse(
        Long id,
        String title,
        String description,
        String targetAudience,
        String trafficType,
        String trafficTypeOther,
        String audienceType,
        String audienceTypeOther,
        String targetLocation,
        String coverageScope,
        List<String> targetStates,
        List<String> targetCities,
        String targetAreaNote,
        LocalDate startDate,
        LocalDate endDate,
        String duration,
        Integer durationDays,
        BigDecimal budgetMinValue,
        String budgetMinUnit,
        BigDecimal budgetMaxValue,
        String budgetMaxUnit,
        BigDecimal budgetMinAmount,
        BigDecimal budgetMaxAmount,
        boolean flexibleBudget,
        String quotationsRequired,
        List<String> agencyPreferences,
        String status,
        Long version,
        Instant createdAt,
        Instant updatedAt
) {

    public static CampaignBriefResponse from(CampaignBrief brief) {
        return new CampaignBriefResponse(
                brief.getId(),
                brief.getTitle(),
                brief.getDescription(),
                brief.getTargetAudience(),
                brief.getTrafficType() != null ? brief.getTrafficType().name() : null,
                brief.getTrafficTypeOther(),
                brief.getAudienceType() != null ? brief.getAudienceType().name() : null,
                brief.getAudienceTypeOther(),
                brief.getTargetLocation(),
                brief.getCoverageScope() != null ? brief.getCoverageScope().name() : null,
                List.copyOf(brief.getTargetStates()),
                List.copyOf(brief.getTargetCities()),
                brief.getTargetAreaNote(),
                brief.getStartDate(),
                brief.getEndDate(),
                brief.getDuration(),
                brief.getDurationDays(),
                brief.getBudgetMinValue(),
                brief.getBudgetMinUnit(),
                brief.getBudgetMaxValue(),
                brief.getBudgetMaxUnit(),
                brief.getBudgetMinAmount(),
                brief.getBudgetMaxAmount(),
                brief.isFlexibleBudget(),
                brief.getQuotationsRequired(),
                List.copyOf(brief.getAgencyPreferences()),
                brief.getStatus().name(),
                brief.getVersion(),
                brief.getCreatedAt(),
                brief.getUpdatedAt()
        );
    }
}
