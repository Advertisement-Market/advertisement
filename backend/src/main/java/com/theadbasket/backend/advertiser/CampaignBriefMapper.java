package com.theadbasket.backend.advertiser;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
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
import com.theadbasket.backend.lov.AudienceType;
import com.theadbasket.backend.lov.CoverageScope;
import com.theadbasket.backend.lov.TrafficType;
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
        Integer durationDays = computeDurationDays(req.startDate(), req.endDate());
        brief.setDurationDays(durationDays);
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
        applyFields(
                brief,
                title,
                description,
                targetAudience,
                null,
                null,
                null,
                null,
                targetLocation,
                startDate,
                endDate,
                duration,
                budgetMinValue,
                budgetMinUnit,
                budgetMaxValue,
                budgetMaxUnit,
                flexibleBudget,
                quotationsRequired,
                agencyPreferences,
                strict);
    }

    /**
     * Applies validated, normalized dashboard fields (including Owner-aligned
     * {@link TrafficType} and {@link AudienceType} LOV fields) to a brief entity.
     */
    public void applyFields(
            CampaignBrief brief,
            String title,
            String description,
            String targetAudience,
            String trafficType,
            String trafficTypeOther,
            String audienceType,
            String audienceTypeOther,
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
        applyFields(
                brief,
                title,
                description,
                targetAudience,
                trafficType,
                trafficTypeOther,
                audienceType,
                audienceTypeOther,
                targetLocation,
                null,
                null,
                null,
                null,
                startDate,
                endDate,
                duration,
                budgetMinValue,
                budgetMinUnit,
                budgetMaxValue,
                budgetMaxUnit,
                flexibleBudget,
                quotationsRequired,
                agencyPreferences,
                strict);
    }

    /**
     * Full dashboard field applier including Owner-aligned LOVs and structured
     * {@link CoverageScope} targeting (states, cities, area note).
     */
    public void applyFields(
            CampaignBrief brief,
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
        String cleanAreaNote = TextUtil.blankToNull(TextUtil.sanitizeText(targetAreaNote));
        String cleanDuration = TextUtil.blankToNull(TextUtil.sanitizeText(duration));
        String cleanQuotes = TextUtil.blankToNull(quotationsRequired);

        CoverageScope parsedScope = parseEnum(
                CoverageScope.class, coverageScope, "coverageScope", "Select a valid coverage scope.", errors);
        List<String> cleanStates = sanitizeStringList(targetStates);
        List<String> cleanCities = sanitizeStringList(targetCities);

        if (parsedScope == CoverageScope.PAN_INDIA) {
            cleanStates = List.of();
            cleanCities = List.of();
        } else if (parsedScope == CoverageScope.STATE) {
            cleanCities = List.of();
            if (strict && cleanStates.isEmpty()) {
                errors.put("targetStates", "Select at least one target state.");
            }
        } else if (parsedScope == CoverageScope.CITY) {
            if (strict && cleanCities.isEmpty()) {
                errors.put("targetCities", "Add at least one target city.");
            }
        } else if (strict && !errors.containsKey("coverageScope") && cleanLocation == null) {
            errors.put("coverageScope", "Select a coverage scope.");
        }

        TrafficType parsedTraffic = parseEnum(
                TrafficType.class, trafficType, "trafficType", "Select a valid traffic type.", errors);
        AudienceType parsedAudience = parseEnum(
                AudienceType.class, audienceType, "audienceType", "Select a valid audience type.", errors);

        String cleanTrafficOther = resolveOtherText(
                parsedTraffic == TrafficType.OTHER,
                trafficTypeOther,
                "trafficTypeOther",
                "Please describe the traffic type.",
                strict,
                errors);
        String cleanAudienceOther = resolveOtherText(
                parsedAudience == AudienceType.OTHER,
                audienceTypeOther,
                "audienceTypeOther",
                "Please describe the audience type.",
                strict,
                errors);

        if (strict && parsedTraffic == null && !errors.containsKey("trafficType") && cleanAudience == null) {
            errors.put("trafficType", "Please select a traffic type.");
        }
        if (strict && parsedAudience == null && !errors.containsKey("audienceType") && cleanAudience == null) {
            errors.put("audienceType", "Please select an audience type.");
        }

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
        brief.setTrafficType(parsedTraffic);
        brief.setTrafficTypeOther(cleanTrafficOther);
        brief.setAudienceType(parsedAudience);
        brief.setAudienceTypeOther(cleanAudienceOther);
        brief.setTargetAudience(cleanAudience != null ? cleanAudience : buildLegacyAudienceSummary(
                parsedTraffic, cleanTrafficOther, parsedAudience, cleanAudienceOther));
        brief.setCoverageScope(parsedScope);
        brief.setTargetAreaNote(cleanAreaNote);
        brief.getTargetStates().clear();
        brief.getTargetStates().addAll(cleanStates);
        brief.getTargetCities().clear();
        brief.getTargetCities().addAll(cleanCities);
        brief.setTargetLocation(cleanLocation != null
                ? cleanLocation
                : buildLocationSummary(parsedScope, cleanStates, cleanCities, cleanAreaNote));
        brief.setStartDate(startDate);
        brief.setEndDate(endDate);
        Integer durationDays = computeDurationDays(startDate, endDate);
        brief.setDurationDays(durationDays);
        brief.setDuration(cleanDuration != null ? cleanDuration : deriveDurationLabel(durationDays));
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

    /**
     * Computes inclusive campaign duration in days from start and end dates.
     * Returns {@code null} when either date is absent or the range is inverted.
     */
    public Integer computeDurationDays(LocalDate startDate, LocalDate endDate) {
        if (startDate == null || endDate == null || endDate.isBefore(startDate)) {
            return null;
        }
        return Math.toIntExact(ChronoUnit.DAYS.between(startDate, endDate) + 1);
    }

    private String deriveDurationLabel(Integer days) {
        if (days == null) {
            return null;
        }
        if (days < 7) {
            return "Less than 1 week";
        }
        if (days <= 14) {
            return "1–2 weeks";
        }
        if (days <= 31) {
            return "1 month";
        }
        if (days <= 92) {
            return "1–3 months";
        }
        if (days <= 183) {
            return "3–6 months";
        }
        if (days <= 366) {
            return "6–12 months";
        }
        return "Ongoing / Long-term";
    }

    private <E extends Enum<E>> E parseEnum(
            Class<E> enumType, String rawValue, String fieldName, String message, Map<String, String> errors) {
        String cleaned = TextUtil.blankToNull(rawValue);
        if (cleaned == null) {
            return null;
        }
        try {
            return Enum.valueOf(enumType, cleaned.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            errors.put(fieldName, message);
            return null;
        }
    }

    private String resolveOtherText(
            boolean isOther,
            String rawOther,
            String fieldName,
            String requiredMessage,
            boolean strict,
            Map<String, String> errors) {
        if (!isOther) {
            return null;
        }
        String cleaned = TextUtil.blankToNull(TextUtil.sanitizeText(rawOther));
        if (strict && cleaned == null) {
            errors.put(fieldName, requiredMessage);
        }
        return cleaned;
    }

    private List<String> sanitizeStringList(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        LinkedHashSet<String> deduped = new LinkedHashSet<>();
        for (String item : raw) {
            String cleaned = TextUtil.blankToNull(TextUtil.sanitizeText(item));
            if (cleaned != null) {
                deduped.add(cleaned);
            }
        }
        return new ArrayList<>(deduped);
    }

    private String buildLocationSummary(
            CoverageScope scope, List<String> states, List<String> cities, String areaNote) {
        if (scope == null) {
            return areaNote;
        }
        String base = switch (scope) {
            case PAN_INDIA -> "Pan India";
            case STATE -> states.isEmpty() ? null : String.join(", ", states);
            case CITY -> cities.isEmpty() ? null : String.join(", ", cities);
        };
        if (base == null) {
            return areaNote;
        }
        String combined = areaNote != null ? base + " (" + areaNote + ")" : base;
        return combined.length() > 300 ? combined.substring(0, 300) : combined;
    }

    private String buildLegacyAudienceSummary(
            TrafficType trafficType,
            String trafficTypeOther,
            AudienceType audienceType,
            String audienceTypeOther) {
        String t = trafficType == null
                ? null
                : (trafficType == TrafficType.OTHER ? trafficTypeOther : trafficType.name());
        String a = audienceType == null
                ? null
                : (audienceType == AudienceType.OTHER ? audienceTypeOther : audienceType.name());
        if (t != null && a != null) {
            return "Traffic: " + t + " · Audience: " + a;
        }
        if (t != null) {
            return "Traffic: " + t;
        }
        return a;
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
        if (deduped.contains("open") && deduped.size() > 1) {
            return List.of("open");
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
