package com.theadbasket.backend.advertiser;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.advertiser.dto.AdvertiserDashboardSummaryResponse;
import com.theadbasket.backend.security.AuthenticatedUser;

/**
 * Aggregated Overview summary endpoint for {@code ROLE_ADVERTISER}.
 */
@RestController
@RequestMapping("/api/advertiser/dashboard")
public class AdvertiserDashboardController {

    private final AdvertiserDashboardService dashboardService;

    public AdvertiserDashboardController(AdvertiserDashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping("/summary")
    public AdvertiserDashboardSummaryResponse getSummary(
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return dashboardService.getSummary(principal.id());
    }
}
