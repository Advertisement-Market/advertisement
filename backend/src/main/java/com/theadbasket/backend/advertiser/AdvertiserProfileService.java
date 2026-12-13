package com.theadbasket.backend.advertiser;

import java.net.URI;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.advertiser.dto.AdvertiserProfileResponse;
import com.theadbasket.backend.advertiser.dto.AdvertiserProfileUpdateRequest;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ConflictException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.common.util.TextUtil;
import com.theadbasket.backend.user.User;

/**
 * Reads and updates the signed-in advertiser's profile (user identity, business details,
 * industries, and office address).
 */
@Service
public class AdvertiserProfileService {

    private static final Logger log = LoggerFactory.getLogger(AdvertiserProfileService.class);

    private final AdvertiserProfileRepository advertiserProfileRepository;

    public AdvertiserProfileService(AdvertiserProfileRepository advertiserProfileRepository) {
        this.advertiserProfileRepository = advertiserProfileRepository;
    }

    @Transactional(readOnly = true)
    public AdvertiserProfileResponse getProfile(Long userId) {
        log.debug("Fetching advertiser profile for user id={}", userId);
        AdvertiserProfile profile = advertiserProfileRepository.findByUserId(userId)
                .orElseThrow(() -> {
                    log.warn("Advertiser profile not found for user id={}", userId);
                    return new ResourceNotFoundException(ErrorCode.ADVERTISER_PROFILE_NOT_FOUND);
                });
        return AdvertiserProfileResponse.from(profile.getUser(), profile);
    }

    @Transactional
    public AdvertiserProfileResponse updateProfile(Long userId, AdvertiserProfileUpdateRequest req) {
        AdvertiserProfile profile = advertiserProfileRepository.findByUserId(userId)
                .orElseThrow(() -> {
                    log.warn("Advertiser profile not found for user id={}", userId);
                    return new ResourceNotFoundException(ErrorCode.ADVERTISER_PROFILE_NOT_FOUND);
                });

        String gstNumber = TextUtil.blankToNull(req.gstNumber());
        if (gstNumber != null) {
            gstNumber = gstNumber.toUpperCase(Locale.ROOT);
        }
        String panNumber = TextUtil.blankToNull(req.panNumber());
        if (panNumber != null) {
            panNumber = panNumber.toUpperCase(Locale.ROOT);
        }
        String contactEmail = req.contactEmail().toLowerCase(Locale.ROOT);
        String website = TextUtil.blankToNull(req.website());

        if (website != null) {
            validateWebsiteUri(website);
        }

        List<String> sanitizedIndustries = sanitizeIndustries(req.industries());

        if (gstNumber != null && advertiserProfileRepository.existsByGstNumberAndUserIdNot(gstNumber, userId)) {
            log.warn("Duplicate GST conflict on profile update for user id={}", userId);
            throw new ConflictException(ErrorCode.GST_ALREADY_EXISTS);
        }

        User user = profile.getUser();
        user.setFirstName(req.firstName());
        user.setLastName(TextUtil.blankToNull(req.lastName()));
        user.setPhone(req.phone());

        profile.setCompanyName(req.companyName());
        profile.setBusinessType(req.businessType());
        profile.setWebsite(website);
        profile.setGstNumber(gstNumber);
        profile.setPanNumber(panNumber);
        profile.setContactDesignation(req.contactDesignation());
        profile.setContactEmail(contactEmail);

        profile.getIndustries().clear();
        profile.getIndustries().addAll(sanitizedIndustries);

        Address address = profile.getAddress();
        if (address == null) {
            address = Address.of(
                    req.addressLine1(),
                    req.addressLine2(),
                    req.landmark(),
                    req.city(),
                    req.state(),
                    req.pincode());
            profile.setAddress(address);
        } else {
            address.setLine1(req.addressLine1());
            address.setLine2(TextUtil.blankToNull(req.addressLine2()));
            address.setLandmark(TextUtil.blankToNull(req.landmark()));
            address.setCity(req.city());
            address.setState(req.state());
            address.setPincode(req.pincode());
        }

        profile.touchUpdatedAt();
        AdvertiserProfile saved = advertiserProfileRepository.saveAndFlush(profile);
        log.info("Updated advertiser profile id={} for user id={}", saved.getId(), userId);
        return AdvertiserProfileResponse.from(user, saved);
    }

    private static void validateWebsiteUri(String website) {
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
                        Map.of("website", "Enter a valid URL (https://…)."));
            }
        } catch (IllegalArgumentException ex) {
            throw BadRequestException.forFieldErrors(
                    ErrorCode.VALIDATION_FAILED,
                    Map.of("website", "Enter a valid URL (https://…)."));
        }
    }

    private static List<String> sanitizeIndustries(List<String> rawIndustries) {
        Set<String> deduped = new LinkedHashSet<>();
        if (rawIndustries != null) {
            for (String item : rawIndustries) {
                String sanitized = TextUtil.sanitizeText(item);
                if (!TextUtil.isBlank(sanitized)) {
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
}
