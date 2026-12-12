package com.theadbasket.backend.owner;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.owner.dto.OwnerOnboardingStatusResponse;
import com.theadbasket.backend.security.AuthenticatedUser;

/**
 * Exposes the owner's real onboarding checklist state for the dashboard Overview card. Sits under
 * {@code /api/owner/**}, which Spring Security restricts to {@code ROLE_OWNER}.
 */
@RestController
@RequestMapping("/api/owner")
public class OwnerOnboardingController {

    private final OwnerOnboardingService ownerOnboardingService;

    public OwnerOnboardingController(OwnerOnboardingService ownerOnboardingService) {
        this.ownerOnboardingService = ownerOnboardingService;
    }

    @GetMapping("/onboarding")
    public OwnerOnboardingStatusResponse getOnboardingStatus(
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ownerOnboardingService.getStatus(principal.id());
    }
}
