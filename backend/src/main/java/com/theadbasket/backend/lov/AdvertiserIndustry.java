package com.theadbasket.backend.lov;

/**
 * Config-driven list of advertiser industries.
 *
 * <p>Display labels live in {@code messages.properties} under
 * {@code lov.advertiserIndustry.*}.
 */
public enum AdvertiserIndustry implements LovType {

    ELECTRONICS,
    HEALTHCARE,
    REAL_ESTATE,
    FMCG,
    EDUCATION,
    FASHION,
    AGRICULTURE,
    TECHNOLOGY,
    OTHER;

    @Override
    public String code() {
        return name();
    }

    @Override
    public String messageKey() {
        return "lov.advertiserIndustry." + name();
    }
}
