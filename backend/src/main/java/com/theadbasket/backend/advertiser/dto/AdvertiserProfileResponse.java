package com.theadbasket.backend.advertiser.dto;

import java.time.Instant;
import java.util.List;

import com.theadbasket.backend.advertiser.AdvertiserProfile;
import com.theadbasket.backend.user.User;

/**
 * Full advertiser profile view combining {@link User} identity, {@link AdvertiserProfile}
 * business data, and the linked {@link AddressDto}. Never exposes credentials or tokens.
 */
public record AdvertiserProfileResponse(
        Long userId,
        String accountEmail,
        String firstName,
        String lastName,
        String phone,
        String role,
        String authProvider,
        Long profileId,
        String companyName,
        String businessType,
        String website,
        String gstNumber,
        String panNumber,
        String contactDesignation,
        String contactEmail,
        List<String> industries,
        AddressDto address,
        Instant updatedAt) {

    public static AdvertiserProfileResponse from(User user, AdvertiserProfile profile) {
        return new AdvertiserProfileResponse(
                user.getId(),
                user.getEmail(),
                user.getFirstName(),
                user.getLastName(),
                user.getPhone(),
                user.getRole().name(),
                user.getAuthProvider().name(),
                profile.getId(),
                profile.getCompanyName(),
                profile.getBusinessType(),
                profile.getWebsite(),
                profile.getGstNumber(),
                profile.getPanNumber(),
                profile.getContactDesignation(),
                profile.getContactEmail(),
                profile.getIndustries() == null ? List.of() : List.copyOf(profile.getIndustries()),
                AddressDto.from(profile.getAddress()),
                profile.getUpdatedAt());
    }
}
