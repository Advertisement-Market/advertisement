package com.theadbasket.backend.advertiser;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Shared constants and allowlists for campaign briefs.
 *
 * <p>Keep {@link #ALLOWED_DURATIONS}, {@link #ALLOWED_BUDGET_UNITS},
 * {@link #ALLOWED_QUOTE_COUNTS}, and {@link #ALLOWED_AGENCY_PREFS} in sync with
 * {@code frontend/src/features/advertiser/advertiserConstants.js}.
 */
public final class CampaignBriefConstants {

    /**
     * Maximum normalized INR amount fitting in {@code NUMERIC(14, 2)} (12 integer digits).
     */
    public static final BigDecimal MAX_BUDGET_INR = new BigDecimal("999999999999.99");

    public static final Set<String> ALLOWED_BUDGET_UNITS = Set.of("thousand", "lakh", "crore");

    public static final Map<String, BigDecimal> UNIT_MULTIPLIERS = Map.of(
            "thousand", new BigDecimal("1000"),
            "lakh", new BigDecimal("100000"),
            "crore", new BigDecimal("10000000")
    );

    public static final List<String> ALLOWED_DURATIONS = List.of(
            "Less than 1 week",
            "1–2 weeks",
            "1 month",
            "1–3 months",
            "3–6 months",
            "6–12 months",
            "Ongoing / Long-term"
    );

    public static final List<String> ALLOWED_QUOTE_COUNTS = List.of(
            "3",
            "5",
            "10",
            "10+"
    );

    public static final List<String> ALLOWED_AGENCY_PREFS = List.of(
            "verified",
            "local",
            "national",
            "international",
            "open"
    );

    public static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "createdAt",
            "updatedAt",
            "startDate",
            "budgetMaxAmount"
    );

    private CampaignBriefConstants() {
    }
}
