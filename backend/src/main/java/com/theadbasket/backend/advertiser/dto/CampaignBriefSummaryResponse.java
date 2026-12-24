package com.theadbasket.backend.advertiser.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import com.theadbasket.backend.advertiser.CampaignBrief;

/**
 * Lightweight campaign brief summary for paginated list responses.
 * Deliberately excludes {@code agencyPreferences} to avoid lazy-collection N+1
 * queries and Hibernate in-memory pagination ({@code HHH000104}).
 */
public record CampaignBriefSummaryResponse(
        Long id,
        String title,
        String targetLocation,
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
        String status,
        Long version,
        Instant createdAt,
        Instant updatedAt
) {

    public static CampaignBriefSummaryResponse from(CampaignBrief brief) {
        return new CampaignBriefSummaryResponse(
                brief.getId(),
                brief.getTitle(),
                brief.getTargetLocation(),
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
                brief.getStatus().name(),
                brief.getVersion(),
                brief.getCreatedAt(),
                brief.getUpdatedAt()
        );
    }
}
