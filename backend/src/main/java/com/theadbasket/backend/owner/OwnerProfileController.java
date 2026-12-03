package com.theadbasket.backend.owner;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.owner.dto.OwnerNotificationPreferenceDto;
import com.theadbasket.backend.owner.dto.OwnerProfileResponse;
import com.theadbasket.backend.owner.dto.OwnerProfileUpdateRequest;
import com.theadbasket.backend.security.AuthenticatedUser;

import jakarta.validation.Valid;

/**
 * Owner self-service for the Profile page: read/update the owner's profile and notification
 * preferences. All routes sit under {@code /api/owner/**}, which Spring Security restricts to
 * {@code ROLE_OWNER}.
 */
@RestController
@RequestMapping("/api/owner")
public class OwnerProfileController {

    private final OwnerProfileService ownerProfileService;

    public OwnerProfileController(OwnerProfileService ownerProfileService) {
        this.ownerProfileService = ownerProfileService;
    }

    @GetMapping("/profile")
    public OwnerProfileResponse getProfile(@AuthenticationPrincipal AuthenticatedUser principal) {
        return ownerProfileService.getProfile(principal.id());
    }

    @PatchMapping("/profile")
    public OwnerProfileResponse updateProfile(@Valid @RequestBody OwnerProfileUpdateRequest request,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ownerProfileService.updateProfile(principal.id(), request);
    }

    @GetMapping("/notification-preferences")
    public OwnerNotificationPreferenceDto getNotificationPreferences(
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ownerProfileService.getNotificationPreferences(principal.id());
    }

    @PutMapping("/notification-preferences")
    public OwnerNotificationPreferenceDto updateNotificationPreferences(
            @Valid @RequestBody OwnerNotificationPreferenceDto request,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ownerProfileService.updateNotificationPreferences(principal.id(), request);
    }
}
