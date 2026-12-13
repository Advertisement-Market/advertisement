package com.theadbasket.backend.advertiser;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.advertiser.dto.AdvertiserProfileResponse;
import com.theadbasket.backend.advertiser.dto.AdvertiserProfileUpdateRequest;
import com.theadbasket.backend.security.AuthenticatedUser;

import jakarta.validation.Valid;

/**
 * Advertiser self-service profile endpoints under {@code /api/advertiser/profile},
 * restricted to {@code ROLE_ADVERTISER} by {@code SecurityConfig}.
 */
@RestController
@RequestMapping("/api/advertiser/profile")
public class AdvertiserProfileController {

    private final AdvertiserProfileService advertiserProfileService;

    public AdvertiserProfileController(AdvertiserProfileService advertiserProfileService) {
        this.advertiserProfileService = advertiserProfileService;
    }

    @GetMapping
    public AdvertiserProfileResponse getProfile(@AuthenticationPrincipal AuthenticatedUser principal) {
        return advertiserProfileService.getProfile(principal.id());
    }

    @PutMapping
    public AdvertiserProfileResponse updateProfile(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody AdvertiserProfileUpdateRequest request) {
        return advertiserProfileService.updateProfile(principal.id(), request);
    }
}
