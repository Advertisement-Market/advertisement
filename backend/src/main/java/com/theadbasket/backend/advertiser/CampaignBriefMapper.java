package com.theadbasket.backend.advertiser;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.util.TextUtil;
import com.theadbasket.backend.registration.dto.CampaignBriefRequest;
import com.theadbasket.backend.user.User;

/**
 * Shared normalizer and mapper for {@link CampaignBrief} entities.
 *
 * <p>This class is the sole writer of {@code budgetMinAmount} and {@code budgetMaxAmount},
 * ensuring original unit values and normalized INR amounts stay consistent.
 */
@Component
public class CampaignBriefMapper {

    private static final Set<String> DURATION_SET = Set.copyOf(CampaignBriefConstants.ALLOWED_DURATIONS);
    private static final Set<String> QUOTE_SET = Set.copyOf(CampaignBriefConstants.ALLOWED_QUOTE_COUNTS);
    private static final Set<String> AGENCY_PREF_SET = Set.copyOf(CampaignBriefConstants.ALLOWED_AGENCY_PREFS);

    /**
     * Builds a new {@link CampaignBrief} from the registration wizard payload.
     * Always sets {@link CampaignStatus#PENDING_REVIEW} and normalizes budget units/amounts.
     */
    public CampaignBrief fromRegistration(CampaignBriefRequest req, User user) {
        CampaignBrief brief = new CampaignBrief();
        brief.setUser(user);
        brief.setStatus(CampaignStatus.PENDING_REVIEW);

        String minUnit = normalizeBudgetUnit(req.budgetMinUnit(), "budgetMinUnit");
        String maxUnit = normalizeBudgetUnit(req.budgetMaxUnit(), "budgetMaxUnit");
        BigDecimal minAmount = normalizeBudgetToInr(req.budgetMinValue(), minUnit, "budgetMinValue");
        BigDecimal maxAmount = normalizeBudgetToInr(req.budgetMaxValue(), maxUnit, "budgetMaxValue");

        brief.setTitle(TextUtil.sanitizeText(req.title()));
        brief.setDescription(TextUtil.sanitizeText(req.description()));
        brief.setTargetAudience(TextUtil.sanitizeText(req.targetAudience()));
        brief.setTargetLocation(TextUtil.sanitizeText(req.targetLocation()));
        brief.setStartDate(req.startDate());
        brief.setEndDate(req.endDate());
        brief.setDuration(TextUtil.sanitizeText(req.duration()));
        brief.setBudgetMinValue(req.budgetMinValue());
        brief.setBudgetMinUnit(minUnit);
        brief.setBudgetMaxValue(req.budgetMaxValue());
        brief.setBudgetMaxUnit(maxUnit);
        brief.setBudgetMinAmount(minAmount);
        brief.setBudgetMaxAmount(maxAmount);
        brief.setFlexibleBudget(req.flexibleBudget());
        brief.setQuotationsRequired(TextUtil.blankToNull(req.quotationsRequired()));
        brief.setAgencyPreferences(new ArrayList<>(req.agencyPreferences()));
        return brief;
    }

    /**
     * Normalizes a budget unit to lowercase and checks it against
     * {@link CampaignBriefConstants#ALLOWED_BUDGET_UNITS}. Blank values become {@code null}.
     */
    public String normalizeBudgetUnit(String rawUnit, String fieldName) {
        String cleaned = TextUtil.blankToNull(rawUnit);
        if (cleaned == null) {
            return null;
        }
        String lower = cleaned.toLowerCase(Locale.ROOT);
        if (!CampaignBriefConstants.ALLOWED_BUDGET_UNITS.contains(lower)) {
            throw BadRequestException.forFieldErrors(
                    ErrorCode.VALIDATION_FAILED,
                    Map.of(fieldName, "Select a valid budget unit (thousand, lakh, or crore)."));
        }
        return lower;
    }

    /**
     * Converts a budget value + normalized unit into INR and enforces
     * {@link CampaignBriefConstants#MAX_BUDGET_INR}.
     */
    public BigDecimal normalizeBudgetToInr(BigDecimal value, String normalizedUnit, String fieldName) {
        if (value == null) {
            return null;
        }
        if (value.compareTo(BigDecimal.ZERO) < 0) {
            throw BadRequestException.forFieldErrors(
                    ErrorCode.VALIDATION_FAILED,
                    Map.of(fieldName, "Budget must be zero or greater."));
        }
        BigDecimal multiplier = normalizedUnit != null
                ? CampaignBriefConstants.UNIT_MULTIPLIERS.get(normalizedUnit)
                : BigDecimal.ONE;
        BigDecimal amount = value.multiply(multiplier).setScale(2, RoundingMode.HALF_UP);
        if (amount.compareTo(CampaignBriefConstants.MAX_BUDGET_INR) > 0) {
            throw BadRequestException.forFieldErrors(
                    ErrorCode.VALIDATION_FAILED,
                    Map.of(fieldName, "Budget exceeds the maximum supported amount."));
        }
        return amount;
    }

    /**
     * Applies validated, normalized dashboard fields to a brief entity.
     * Enforces strict allowlists for {@code duration}, {@code quotationsRequired},
     * {@code budgetMinUnit}/{@code budgetMaxUnit}, and {@code agencyPreferences}.
     * Blank/null values are permitted only when {@code strict} is {@code false} (DRAFT).
     */
    public void applyFields(
            CampaignBrief brief,
            String title,
            String description,
            String targetAudience,
            String targetLocation,
            java.time.LocalDate startDate,
            java.time.LocalDate endDate,
            String duration,
            BigDecimal budgetMinValue,
            String budgetMinUnit,
            BigDecimal budgetMaxValue,
            String budgetMaxUnit,
            boolean flexibleBudget,
            String quotationsRequired,
            List<String> agencyPreferences,
            boolean strict) {

        Map<String, String> errors = new LinkedHashMap<>();

        String cleanTitle = TextUtil.sanitizeText(title);
        String cleanDesc = TextUtil.blankToNull(TextUtil.sanitizeText(description));
        String cleanAudience = TextUtil.blankToNull(TextUtil.sanitizeText(targetAudience));
        String cleanLocation = TextUtil.blankToNull(TextUtil.sanitizeText(targetLocation));
        String cleanDuration = TextUtil.blankToNull(TextUtil.sanitizeText(duration));
        String cleanQuotes = TextUtil.blankToNull(quotationsRequired);

        if (cleanDuration != null && !DURATION_SET.contains(cleanDuration)) {
            errors.put("duration", "Select a valid campaign duration.");
        }
        if (cleanQuotes != null && !QUOTE_SET.contains(cleanQuotes)) {
            errors.put("quotationsRequired", "Select a valid number of quotations.");
        }

        List<String> cleanPrefs = sanitizeAndValidateAgencyPrefs(agencyPreferences, strict, errors);

        String normMinUnit = safeNormalizeUnit(budgetMinUnit, "budgetMinUnit", errors);
        String normMaxUnit = safeNormalizeUnit(budgetMaxUnit, "budgetMaxUnit", errors);
        BigDecimal minAmount = safeNormalizeAmount(budgetMinValue, normMinUnit, "budgetMinValue", errors);
        BigDecimal maxAmount = safeNormalizeAmount(budgetMaxValue, normMaxUnit, "budgetMaxValue", errors);

        if (minAmount != null && maxAmount != null && maxAmount.compareTo(minAmount) < 0) {
            errors.put("budgetMaxValue", "Maximum budget must be greater than or equal to minimum budget.");
        }
        if (startDate != null && endDate != null && endDate.isBefore(startDate)) {
            errors.put("endDate", "End date must be on or after start date.");
        }

        if (!errors.isEmpty()) {
            throw BadRequestException.forFieldErrors(ErrorCode.VALIDATION_FAILED, errors);
        }

        brief.setTitle(cleanTitle);
        brief.setDescription(cleanDesc);
        brief.setTargetAudience(cleanAudience);
        brief.setTargetLocation(cleanLocation);
        brief.setStartDate(startDate);
        brief.setEndDate(endDate);
        brief.setDuration(cleanDuration);
        brief.setBudgetMinValue(budgetMinValue);
        brief.setBudgetMinUnit(normMinUnit);
        brief.setBudgetMaxValue(budgetMaxValue);
        brief.setBudgetMaxUnit(normMaxUnit);
        brief.setBudgetMinAmount(minAmount);
        brief.setBudgetMaxAmount(maxAmount);
        brief.setFlexibleBudget(flexibleBudget);
        brief.setQuotationsRequired(cleanQuotes);
        brief.getAgencyPreferences().clear();
        brief.getAgencyPreferences().addAll(cleanPrefs);
    }

    private List<String> sanitizeAndValidateAgencyPrefs(
            List<String> rawPrefs, boolean strict, Map<String, String> errors) {
        if (rawPrefs == null) {
            if (strict) {
                errors.put("agencyPreferences", "Select at least one agency preference.");
            }
            return List.of();
        }
        LinkedHashSet<String> deduped = new LinkedHashSet<>();
        for (String item : rawPrefs) {
            String cleaned = TextUtil.blankToNull(TextUtil.sanitizeText(item));
            if (cleaned == null) {
                continue;
            }
            if (!AGENCY_PREF_SET.contains(cleaned)) {
                errors.put("agencyPreferences", "Select valid agency preferences.");
                return List.of();
            }
            deduped.add(cleaned);
        }
        if (strict && deduped.isEmpty()) {
            errors.put("agencyPreferences", "Select at least one agency preference.");
        }
        return new ArrayList<>(deduped);
    }

    private String safeNormalizeUnit(String rawUnit, String fieldName, Map<String, String> errors) {
        try {
            return normalizeBudgetUnit(rawUnit, fieldName);
        } catch (BadRequestException ex) {
            errors.putAll(ex.getFieldErrors());
            return null;
        }
    }

    private BigDecimal safeNormalizeAmount(
            BigDecimal value, String unit, String fieldName, Map<String, String> errors) {
        if (errors.containsKey(fieldName.replace("Value", "Unit"))) {
            return null;
        }
        try {
            return normalizeBudgetToInr(value, unit, fieldName);
        } catch (BadRequestException ex) {
            errors.putAll(ex.getFieldErrors());
            return null;
        }
    }
}
