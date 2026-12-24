package com.theadbasket.backend.advertiser.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import com.theadbasket.backend.advertiser.dto.CampaignValidationGroups.Submit;
import com.theadbasket.backend.advertiser.dto.CampaignValidationGroups.Update;
import com.theadbasket.backend.common.util.TextUtil;
import com.theadbasket.backend.common.validation.SanitizeText;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/**
 * Request body for creating or updating a campaign brief.
 *
 * <p>Validated programmatically in {@code CampaignBriefService} using
 * {@link CampaignValidationGroups.Draft} when the resulting status is {@code DRAFT},
 * or {@link CampaignValidationGroups.Submit} otherwise. On update,
 * {@link CampaignValidationGroups.Update} is also validated so {@code version} is required.
 */
public record CampaignBriefUpsertRequest(
        @SanitizeText
        @NotBlank(message = "Project title is required.")
        @Size(max = 200)
        String title,

        @SanitizeText
        @NotBlank(message = "Project description is required.", groups = Submit.class)
        @Size(max = 2000)
        String description,

        @SanitizeText
        @Size(max = 500)
        String targetAudience,

        @Size(max = 60)
        String trafficType,

        @SanitizeText
        @Size(max = 120)
        String trafficTypeOther,

        @Size(max = 60)
        String audienceType,

        @SanitizeText
        @Size(max = 120)
        String audienceTypeOther,

        @SanitizeText
        @Size(max = 300)
        String targetLocation,

        @Size(max = 20)
        String coverageScope,

        @Size(max = 40)
        List<@Size(max = 100) String> targetStates,

        @Size(max = 50)
        List<@Size(max = 100) String> targetCities,

        @SanitizeText
        @Size(max = 300)
        String targetAreaNote,

        @NotNull(message = "Start date is required.", groups = Submit.class)
        LocalDate startDate,

        @NotNull(message = "End date is required.", groups = Submit.class)
        LocalDate endDate,

        @SanitizeText
        @NotBlank(message = "Duration is required.", groups = Submit.class)
        @Size(max = 50)
        String duration,

        @NotNull(message = "Minimum budget is required.", groups = Submit.class)
        @PositiveOrZero(message = "Minimum budget must be zero or greater.")
        BigDecimal budgetMinValue,

        @Size(max = 20)
        String budgetMinUnit,

        @NotNull(message = "Maximum budget is required.", groups = Submit.class)
        @PositiveOrZero(message = "Maximum budget must be zero or greater.")
        BigDecimal budgetMaxValue,

        @Size(max = 20)
        String budgetMaxUnit,

        Boolean flexibleBudget,

        @NotBlank(message = "Number of quotations required.", groups = Submit.class)
        @Size(max = 20)
        String quotationsRequired,

        @NotEmpty(message = "Select at least one agency preference.", groups = Submit.class)
        @Size(max = 10)
        List<@Size(max = 80) String> agencyPreferences,

        Boolean submit,

        @NotNull(message = "Version is required to update a campaign brief.", groups = Update.class)
        Long version
) {

    public CampaignBriefUpsertRequest {
        title = TextUtil.sanitizeText(title);
        description = TextUtil.sanitizeText(description);
        targetAudience = TextUtil.sanitizeText(targetAudience);
        trafficType = trafficType != null ? trafficType.trim() : null;
        trafficTypeOther = TextUtil.sanitizeText(trafficTypeOther);
        audienceType = audienceType != null ? audienceType.trim() : null;
        audienceTypeOther = TextUtil.sanitizeText(audienceTypeOther);
        targetLocation = TextUtil.sanitizeText(targetLocation);
        coverageScope = coverageScope != null ? coverageScope.trim() : null;
        targetAreaNote = TextUtil.sanitizeText(targetAreaNote);
        duration = TextUtil.sanitizeText(duration);
        budgetMinUnit = budgetMinUnit != null ? budgetMinUnit.trim() : null;
        budgetMaxUnit = budgetMaxUnit != null ? budgetMaxUnit.trim() : null;
        quotationsRequired = quotationsRequired != null ? quotationsRequired.trim() : null;
        flexibleBudget = Boolean.TRUE.equals(flexibleBudget);
    }

    public boolean shouldSubmit() {
        return submit == null || submit;
    }
}
