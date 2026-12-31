package com.theadbasket.backend.registration;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.advertiser.AdvertiserInputNormalizer;

import com.theadbasket.backend.advertiser.AdvertiserProfile;
import com.theadbasket.backend.advertiser.AdvertiserProfileRepository;
import com.theadbasket.backend.advertiser.CampaignBriefMapper;
import com.theadbasket.backend.advertiser.CampaignBriefRepository;
import com.theadbasket.backend.auth.AuthService;
import com.theadbasket.backend.auth.dto.AuthResponse;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ConflictException;
import com.theadbasket.backend.config.RolePolicyProperties;
import com.theadbasket.backend.lov.LovService;
import com.theadbasket.backend.registration.dto.AdvertiserRegistrationRequest;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;

/**
 * Advertiser onboarding: account (attach/create) + advertiser profile + first
 * campaign brief.
 */
@Service
public class AdvertiserRegistrationService {

    private static final Logger log = LoggerFactory.getLogger(AdvertiserRegistrationService.class);

    private final AccountRegistrar accountRegistrar;
    private final AuthService authService;
    private final AdvertiserProfileRepository advertiserProfileRepository;
    private final CampaignBriefRepository campaignBriefRepository;
    private final CampaignBriefMapper campaignBriefMapper;
    private final RolePolicyProperties rolePolicyProperties;
    private final LovService lovService;
    private final ApplicationEventPublisher eventPublisher;

    public AdvertiserRegistrationService(AccountRegistrar accountRegistrar,
            AuthService authService,
            AdvertiserProfileRepository advertiserProfileRepository,
            CampaignBriefRepository campaignBriefRepository,
            CampaignBriefMapper campaignBriefMapper,
            RolePolicyProperties rolePolicyProperties,
            LovService lovService,
            ApplicationEventPublisher eventPublisher) {
        this.accountRegistrar = accountRegistrar;
        this.authService = authService;
        this.advertiserProfileRepository = advertiserProfileRepository;
        this.campaignBriefRepository = campaignBriefRepository;
        this.campaignBriefMapper = campaignBriefMapper;
        this.rolePolicyProperties = rolePolicyProperties;
        this.lovService = lovService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public AuthResponse register(AdvertiserRegistrationRequest request, Long currentUserId) {
        if (!rolePolicyProperties.isEnabled(Role.ADVERTISER)) {
            throw new BadRequestException(ErrorCode.ADVERTISER_REGISTRATION_UNAVAILABLE);

        }

        String website = AdvertiserInputNormalizer.normalizeWebsite(request.website());
        String businessType = lovService.resolveAdvertiserBusinessType(request.businessType());
        List<String> industries = lovService.resolveAdvertiserIndustries(request.industries());
        String gstNumber = AdvertiserInputNormalizer.normalizeCode(request.gstNumber());
        if (gstNumber != null && advertiserProfileRepository.existsByGstNumber(gstNumber)) {
            throw new ConflictException(ErrorCode.GST_ALREADY_EXISTS);
        }

        User user = accountRegistrar.attachOrCreate(currentUserId, request.firstName().trim(),
                request.lastName(), request.accountEmail(), request.password(), request.contactPhone(),
                Role.ADVERTISER);
        Address address = Address.of(
                request.addressLine1(),
                request.addressLine2(),
                request.landmark(),
                request.city(),
                request.state(),
                request.pincode()
        );

        AdvertiserProfile profile = new AdvertiserProfile();
        profile.setUser(user);
        profile.setCompanyName(request.companyName().trim());
        profile.setBusinessType(businessType);
        profile.setWebsite(website);
        profile.setGstNumber(gstNumber);
        profile.setPanNumber(AdvertiserInputNormalizer.normalizeCode(request.panNumber()));
        profile.setContactDesignation(request.contactDesignation());
        profile.setContactEmail(request.contactEmail().trim().toLowerCase(Locale.ROOT));
        profile.setAddress(address);
        profile.setIndustries(new ArrayList<>(industries));
        advertiserProfileRepository.save(profile);

        String briefTitle = null;
        if (request.project() != null) {
            var savedBrief = campaignBriefRepository.save(campaignBriefMapper.fromRegistration(request.project(), user));
            briefTitle = savedBrief.getTitle();
        }
        eventPublisher.publishEvent(new AdvertiserRegisteredEvent(user.getId(), briefTitle));
        log.info("Advertiser registration complete for user id={}", user.getId());
        return authService.issueTokensFor(user);
    }
}
