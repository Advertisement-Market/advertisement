package com.theadbasket.backend.lov;

/**
 * Config-driven geographic targeting scope for an advertiser campaign brief.
 *
 * <p>Constants are the canonical codes persisted on {@code campaign_briefs.coverage_scope};
 * display labels live in {@code messages.properties} under {@code lov.coverageScope.*}.
 */
public enum CoverageScope implements LovType {

    CITY,
    STATE,
    PAN_INDIA;

    @Override
    public String code() {
        return name();
    }

    @Override
    public String messageKey() {
        return "lov.coverageScope." + name();
    }
}
