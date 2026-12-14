package com.theadbasket.backend.lov;

/**
 * Config-driven list of advertiser business types.
 *
 * <p>Display labels live in {@code messages.properties} under
 * {@code lov.advertiserBusinessType.*}.
 */
public enum AdvertiserBusinessType implements LovType {

    STARTUP,
    SME,
    CORPORATE,
    MANUFACTURER,
    RETAILER,
    SERVICE_PROVIDER,
    EDUCATIONAL_INSTITUTION,
    NGO,
    GOVERNMENT_ORGANIZATION,
    OTHER;

    @Override
    public String code() {
        return name();
    }

    @Override
    public String messageKey() {
        return "lov.advertiserBusinessType." + name();
    }
}
