package com.theadbasket.backend.advertiser;

/**
 * Supported asset categories for an advertiser profile.
 */
public enum AdvertiserMediaCategory {
    /** Public brand logo image (JPEG / PNG, max 10 MB). */
    LOGO(false),

    /** Private company profile / brochure document (PDF / JPEG / PNG, max 20 MB). */
    COMPANY_PROFILE(true),

    /** Private company registration certificate (PDF / JPEG / PNG, max 20 MB). */
    REG_CERTIFICATE(true),

    /** Private MSME / Udyam registration certificate (PDF / JPEG / PNG, max 20 MB). */
    MSME_CERTIFICATE(true);

    private final boolean isPrivate;

    AdvertiserMediaCategory(boolean isPrivate) {
        this.isPrivate = isPrivate;
    }

    public boolean isPrivate() {
        return isPrivate;
    }
}
