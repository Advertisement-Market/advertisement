package com.theadbasket.backend.advertiser;

import java.util.List;
import java.util.Locale;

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
import com.theadbasket.backend.lov.LovService;
import com.theadbasket.backend.user.User;

/**
 * Reads and updates the signed-in advertiser's profile (user identity, business details,
 * industries, and office address).
 */
@Service
public class AdvertiserProfileService {

    private static final Logger log = LoggerFactory.getLogger(AdvertiserProfileService.class);

    private final AdvertiserProfileRepository advertiserProfileRepository;
    private final LovService lovService;

    public AdvertiserProfileService(
            AdvertiserProfileRepository advertiserProfileRepository,
            LovService lovService) {
        this.advertiserProfileRepository = advertiserProfileRepository;
        this.lovService = lovService;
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

        String gstNumber = AdvertiserInputNormalizer.normalizeCode(req.gstNumber());
        String panNumber = AdvertiserInputNormalizer.normalizeCode(req.panNumber());
        String contactEmail = req.contactEmail().toLowerCase(Locale.ROOT);
        String website = AdvertiserInputNormalizer.normalizeWebsite(req.website());
        String businessType = lovService.resolveAdvertiserBusinessType(req.businessType());
        List<String> sanitizedIndustries = lovService.resolveAdvertiserIndustries(req.industries());

        if (gstNumber != null && advertiserProfileRepository.existsByGstNumberAndUserIdNot(gstNumber, userId)) {
            log.warn("Duplicate GST conflict on profile update for user id={}", userId);
            throw new ConflictException(ErrorCode.GST_ALREADY_EXISTS);
        }

        User user = profile.getUser();
        user.setFirstName(req.firstName());
        user.setLastName(TextUtil.blankToNull(req.lastName()));
        user.setPhone(req.phone());

        profile.setCompanyName(req.companyName());
        profile.setBusinessType(businessType);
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
}
