package com.theadbasket.backend.advertiser;

import java.net.URI;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.util.TextUtil;

/**
 * Shared input normalizer and allowlist validator for advertiser registration and profile updates.
 */
public final class AdvertiserInputNormalizer {

    // Keep in sync with INDUSTRIES in frontend/src/features/advertiser/advertiserConstants.js
    public static final Set<String> ALLOWED_INDUSTRIES = Set.of(
            "Electronics",
            "Healthcare",
            "Real Estate",
            "FMCG",
            "Education",
            "Fashion",
            "Agriculture",
            "Technology",
            "Other");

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

    public static List<String> normalizeIndustries(List<String> rawIndustries) {
        Set<String> deduped = new LinkedHashSet<>();
        if (rawIndustries != null) {
            for (String item : rawIndustries) {
                String sanitized = TextUtil.sanitizeText(item);
                if (!TextUtil.isBlank(sanitized)) {
                    if (!ALLOWED_INDUSTRIES.contains(sanitized)) {
                        throw BadRequestException.forFieldErrors(
                                ErrorCode.VALIDATION_FAILED,
                                Map.of("industries", "Select valid industries from the allowed list."));
                    }
                    deduped.add(sanitized);
                }
            }
        }
        if (deduped.isEmpty()) {
            throw BadRequestException.forFieldErrors(
                    ErrorCode.VALIDATION_FAILED,
                    Map.of("industries", "Select at least one industry."));
        }
        return List.copyOf(deduped);
    }

    public static String normalizeCode(String rawCode) {
        String cleaned = TextUtil.blankToNull(rawCode);
        return cleaned != null ? cleaned.toUpperCase(Locale.ROOT) : null;
    }
}
