package com.theadbasket.backend.advertiser;

import java.net.URI;
import java.util.Locale;
import java.util.Map;

import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.util.TextUtil;

/**
 * Shared website and tax-code normalizer for advertiser registration and profile updates.
 */
public final class AdvertiserInputNormalizer {

    private static final String WEBSITE_ERROR = "Enter a valid URL (https://…).";

    private AdvertiserInputNormalizer() {
    }

    public static String normalizeWebsite(String rawWebsite) {
        String website = TextUtil.blankToNull(rawWebsite);
        if (website == null) {
            return null;
        }
        try {
            URI uri = URI.create(website);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null
                    || (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme))
                    || host == null
                    || host.isBlank()) {
                throw BadRequestException.forFieldErrors(
                        ErrorCode.VALIDATION_FAILED,
                        Map.of("website", WEBSITE_ERROR));
            }
        } catch (IllegalArgumentException ex) {
            throw BadRequestException.forFieldErrors(
                    ErrorCode.VALIDATION_FAILED,
                    Map.of("website", WEBSITE_ERROR));
        }
        return website;
    }

    public static String normalizeCode(String rawCode) {
        String cleaned = TextUtil.blankToNull(rawCode);
        return cleaned != null ? cleaned.toUpperCase(Locale.ROOT) : null;
    }
}
