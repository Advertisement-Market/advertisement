package com.theadbasket.backend.advertiser;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.billboard.dto.MarketplaceBillboardSummary;
import com.theadbasket.backend.common.web.PageResponse;
import com.theadbasket.backend.security.AuthenticatedUser;

/**
 * Advertiser-scoped billboard shortlist endpoints (requires {@code ROLE_ADVERTISER}
 * via {@code /api/advertiser/**} in {@code SecurityConfig}).
 */
@RestController
@RequestMapping("/api/advertiser/saved-billboards")
public class SavedBillboardController {

    private static final int DEFAULT_SIZE = 12;
    private static final int MAX_SIZE = 50;

    private final SavedBillboardService savedBillboardService;

    public SavedBillboardController(SavedBillboardService savedBillboardService) {
        this.savedBillboardService = savedBillboardService;
    }

    @GetMapping
    public PageResponse<MarketplaceBillboardSummary> listSaved(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "" + DEFAULT_SIZE) int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, MAX_SIZE));
        Pageable pageable = PageRequest.of(safePage, safeSize);
        return savedBillboardService.listSaved(principal.id(), pageable);
    }

    @PostMapping("/{listingId}")
    public ResponseEntity<MarketplaceBillboardSummary> save(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long listingId) {
        SavedBillboardService.SaveResult result = savedBillboardService.save(principal.id(), listingId);
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(result.summary());
    }

    @DeleteMapping("/{listingId}")
    public ResponseEntity<Void> unsave(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long listingId) {
        savedBillboardService.unsave(principal.id(), listingId);
        return ResponseEntity.noContent().build();
    }
}
