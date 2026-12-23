package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.lov.CoverageScope;

class CampaignBriefMapperTest {

    private final CampaignBriefMapper mapper = new CampaignBriefMapper();

    @Test
    void normalizesBudgetUnitsAndCalculatesInrAmounts() {
        assertThat(mapper.normalizeBudgetUnit(" Lakh ", "budgetMinUnit")).isEqualTo("lakh");
        assertThat(mapper.normalizeBudgetUnit("   ", "budgetMinUnit")).isNull();
        assertThat(mapper.normalizeBudgetToInr(new BigDecimal("2.5"), "lakh", "budgetMinValue"))
                .isEqualByComparingTo("250000.00");
        assertThat(mapper.normalizeBudgetToInr(new BigDecimal("50"), "thousand", "budgetMinValue"))
                .isEqualByComparingTo("50000.00");
        assertThat(mapper.normalizeBudgetToInr(new BigDecimal("1.2"), "crore", "budgetMaxValue"))
                .isEqualByComparingTo("12000000.00");
    }

    @Test
    void rejectsUnknownBudgetUnit() {
        assertThatThrownBy(() -> mapper.normalizeBudgetUnit("million", "budgetMinUnit"))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors())
                        .containsKey("budgetMinUnit"));
    }

    @Test
    void rejectsBudgetOverflowBeyondNumeric14Scale2() {
        assertThatThrownBy(() -> mapper.normalizeBudgetToInr(
                new BigDecimal("100000"), "crore", "budgetMaxValue"))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors())
                        .containsKey("budgetMaxValue"));
    }

    @Test
    void rejectsCrossUnitInvertedBudgetRange() {
        CampaignBrief brief = new CampaignBrief();
        assertThatThrownBy(() -> mapper.applyFields(
                brief,
                "Launch Campaign",
                "Description",
                "Commuters",
                "Mumbai",
                LocalDate.of(2027, 1, 1),
                LocalDate.of(2027, 1, 31),
                "1 month",
                new BigDecimal("1"),
                "lakh",
                new BigDecimal("50"),
                "thousand",
                false,
                "5",
                List.of("verified"),
                true))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors())
                        .containsKey("budgetMaxValue"));
    }

    @Test
    void rejectsDisallowedDurationQuoteAndAgencyPrefs() {
        CampaignBrief brief = new CampaignBrief();
        assertThatThrownBy(() -> mapper.applyFields(
                brief,
                "Launch Campaign",
                "Description",
                "Commuters",
                "Mumbai",
                LocalDate.of(2027, 1, 1),
                LocalDate.of(2027, 1, 31),
                "99 years",
                new BigDecimal("1"),
                "lakh",
                new BigDecimal("2"),
                "lakh",
                false,
                "99",
                List.of("not-allowed"),
                true))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors())
                        .containsKeys("duration", "quotationsRequired", "agencyPreferences"));
    }

    @ParameterizedTest
    @CsvSource({
            "DRAFT, false, DRAFT",
            "DRAFT, true, PENDING_REVIEW",
            "PENDING_REVIEW, false, PENDING_REVIEW",
            "PENDING_REVIEW, true, PENDING_REVIEW",
            "SCHEDULED, false, PENDING_REVIEW",
            "SCHEDULED, true, PENDING_REVIEW"
    })
    void statusAfterEditFollowsTransitionTable(
            CampaignStatus current, boolean submit, CampaignStatus expected) {
        assertThat(current.afterEdit(submit)).isEqualTo(expected);
    }

    @Test
    void nonEditableStatusThrowsOnAfterEdit() {
        assertThatThrownBy(() -> CampaignStatus.ACTIVE.afterEdit(true))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CampaignStatus.COMPLETED.afterEdit(true))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CampaignStatus.CANCELLED.afterEdit(false))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void fromRegistrationAndApplyFieldsProduceIdenticalNormalizedBudgets() {
        var req = new com.theadbasket.backend.registration.dto.CampaignBriefRequest(
                "Parity Campaign", "Desc", "Aud", "Mumbai",
                LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31), "1 month",
                new BigDecimal("50"), "Thousand", new BigDecimal("2.5"), "Lakh",
                false, "5", List.of("verified"));

        CampaignBrief fromReg = mapper.fromRegistration(req, null);

        CampaignBrief fromDash = new CampaignBrief();
        mapper.applyFields(
                fromDash, req.title(), req.description(), req.targetAudience(), req.targetLocation(),
                req.startDate(), req.endDate(), req.duration(),
                req.budgetMinValue(), req.budgetMinUnit(), req.budgetMaxValue(), req.budgetMaxUnit(),
                req.flexibleBudget(), req.quotationsRequired(), req.agencyPreferences(), true);

        assertThat(fromReg.getBudgetMinAmount()).isEqualByComparingTo(fromDash.getBudgetMinAmount());
        assertThat(fromReg.getBudgetMaxAmount()).isEqualByComparingTo(fromDash.getBudgetMaxAmount());
        assertThat(fromReg.getBudgetMinUnit()).isEqualTo(fromDash.getBudgetMinUnit());
        assertThat(fromReg.getBudgetMaxUnit()).isEqualTo(fromDash.getBudgetMaxUnit());
    }

    @Test
    void draftWithOnlyMinBudgetSkipsCrossUnitRangeCheck() {
        CampaignBrief draft = new CampaignBrief();
        mapper.applyFields(
                draft, "Partial Draft", null, null, null, null, null, null,
                new BigDecimal("5"), "lakh", null, null, false, null, null, false);

        assertThat(draft.getBudgetMinAmount()).isEqualByComparingTo("500000.00");
        assertThat(draft.getBudgetMaxAmount()).isNull();
    }

    @Test
    void mapsTrafficAndAudienceLovEnumsAndRequiresOtherTextWhenStrict() {
        CampaignBrief brief = new CampaignBrief();
        mapper.applyFields(
                brief, "LOV Campaign", "Desc", null,
                "CITY_URBAN", "ignored", "OTHER", "Airport flyers",
                "Mumbai", LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31), "1 month",
                new BigDecimal("1"), "lakh", new BigDecimal("2"), "lakh",
                false, "5", List.of("verified"), true);

        assertThat(brief.getTrafficType()).isEqualTo(com.theadbasket.backend.lov.TrafficType.CITY_URBAN);
        assertThat(brief.getTrafficTypeOther()).isNull();
        assertThat(brief.getAudienceType()).isEqualTo(com.theadbasket.backend.lov.AudienceType.OTHER);
        assertThat(brief.getAudienceTypeOther()).isEqualTo("Airport flyers");
        assertThat(brief.getTargetAudience()).isEqualTo("Traffic: CITY_URBAN · Audience: Airport flyers");

        assertThatThrownBy(() -> mapper.applyFields(
                new CampaignBrief(), "Missing Other", "Desc", null,
                "OTHER", "   ", "BAD_ENUM", null,
                "Mumbai", LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31), "1 month",
                new BigDecimal("1"), "lakh", new BigDecimal("2"), "lakh",
                false, "5", List.of("verified"), true))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors())
                        .containsKeys("trafficTypeOther", "audienceType"));
    }

    @Test
    void computesInclusiveDurationDaysAndDerivesLabelWhenOmitted() {
        CampaignBrief brief = new CampaignBrief();
        mapper.applyFields(
                brief, "Timeline Campaign", "Desc", null,
                "CITY_URBAN", null, "COMMUTERS", null,
                "Mumbai", LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31), null,
                new BigDecimal("1"), "lakh", new BigDecimal("2"), "lakh",
                false, "5", List.of("verified"), true);

        assertThat(brief.getDurationDays()).isEqualTo(31);
        assertThat(brief.getDuration()).isEqualTo("1 month");
    }

    @Test
    void normalizesOpenAgencyPreferenceToBeMutuallyExclusive() {
        CampaignBrief brief = new CampaignBrief();
        mapper.applyFields(
                brief, "Open Prefs Campaign", "Desc", null,
                "CITY_URBAN", null, "COMMUTERS", null,
                "Mumbai", LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31), null,
                new BigDecimal("1"), "lakh", new BigDecimal("2"), "lakh",
                false, "5", List.of("verified", "open", "local"), true);

        assertThat(brief.getAgencyPreferences()).containsExactly("open");
    }

    @Test
    void validatesCoverageScopeAndBuildsLocationSummary() {
        CampaignBrief brief = new CampaignBrief();
        mapper.applyFields(
                brief, "Geo Campaign", "Desc", null,
                "CITY_URBAN", null, "COMMUTERS", null,
                null, "CITY", List.of("Maharashtra"), List.of("Mumbai", "Pune", "Mumbai"), "Bandra",
                LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31), null,
                new BigDecimal("1"), "lakh", new BigDecimal("2"), "lakh",
                false, "5", List.of("verified"), true);

        assertThat(brief.getCoverageScope()).isEqualTo(CoverageScope.CITY);
        assertThat(brief.getTargetStates()).containsExactly("Maharashtra");
        assertThat(brief.getTargetCities()).containsExactly("Mumbai", "Pune");
        assertThat(brief.getTargetAreaNote()).isEqualTo("Bandra");
        assertThat(brief.getTargetLocation()).isEqualTo("Mumbai, Pune (Bandra)");

        assertThatThrownBy(() -> mapper.applyFields(
                new CampaignBrief(), "Missing Cities", "Desc", null,
                "CITY_URBAN", null, "COMMUTERS", null,
                null, "CITY", List.of("Maharashtra"), List.of(), null,
                LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31), null,
                new BigDecimal("1"), "lakh", new BigDecimal("2"), "lakh",
                false, "5", List.of("verified"), true))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors())
                        .containsKey("targetCities"));
    }
}
