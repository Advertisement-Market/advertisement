package com.theadbasket.backend.advertiser;

import java.util.Map;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.advertiser.dto.CampaignBriefResponse;
import com.theadbasket.backend.advertiser.dto.CampaignBriefSummaryResponse;
import com.theadbasket.backend.advertiser.dto.CampaignBriefUpsertRequest;
import com.theadbasket.backend.advertiser.dto.CampaignPageResponse;
import com.theadbasket.backend.advertiser.dto.CampaignSummaryResponse;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.security.AuthenticatedUser;

/**
 * REST endpoints for advertiser campaign brief management.
 * All routes under {@code /api/advertiser/**} require {@code ROLE_ADVERTISER}.
 */
@RestController
@RequestMapping("/api/advertiser/campaigns")
public class CampaignBriefController {

    private static final int DEFAULT_PAGE_SIZE = 10;
    private static final int MAX_PAGE_SIZE = 50;

    private final CampaignBriefService campaignBriefService;

    public CampaignBriefController(CampaignBriefService campaignBriefService) {
        this.campaignBriefService = campaignBriefService;
    }

    @GetMapping
    public CampaignPageResponse<CampaignBriefSummaryResponse> list(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(required = false) CampaignStatus status,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "" + DEFAULT_PAGE_SIZE) int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(MAX_PAGE_SIZE, size));
        Sort resolvedSort = parseSort(sort);
        Pageable pageable = PageRequest.of(safePage, safeSize, resolvedSort);
        return campaignBriefService.listCampaigns(principal.id(), status, q, pageable);
    }

    @GetMapping("/summary")
    public CampaignSummaryResponse summary(@AuthenticationPrincipal AuthenticatedUser principal) {
        return campaignBriefService.getSummary(principal.id());
    }

    @GetMapping("/{id}")
    public CampaignBriefResponse getOne(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long id) {
        return campaignBriefService.getCampaign(principal.id(), id);
    }

    @PostMapping
    public ResponseEntity<CampaignBriefResponse> create(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestBody CampaignBriefUpsertRequest request) {
        CampaignBriefResponse created = campaignBriefService.createCampaign(principal.id(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public CampaignBriefResponse update(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long id,
            @RequestBody CampaignBriefUpsertRequest request) {
        return campaignBriefService.updateCampaign(principal.id(), id, request);
    }

    @PatchMapping("/{id}/cancel")
    public CampaignBriefResponse cancel(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long id) {
        return campaignBriefService.cancelCampaign(principal.id(), id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteDraft(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long id) {
        campaignBriefService.deleteDraft(principal.id(), id);
        return ResponseEntity.noContent().build();
    }

    private Sort parseSort(String sortParam) {
        String[] parts = sortParam.split(",", 2);
        String field = parts[0].trim();
        if (!CampaignBriefConstants.ALLOWED_SORT_FIELDS.contains(field)) {
            throw BadRequestException.forFieldErrors(
                    ErrorCode.VALIDATION_FAILED,
                    Map.of("sort", "Unsupported sort field: " + field));
        }
        Sort.Direction direction = Sort.Direction.DESC;
        if (parts.length == 2) {
            String rawDir = parts[1].trim();
            if ("asc".equalsIgnoreCase(rawDir)) {
                direction = Sort.Direction.ASC;
            } else if (!"desc".equalsIgnoreCase(rawDir)) {
                throw BadRequestException.forFieldErrors(
                        ErrorCode.VALIDATION_FAILED,
                        Map.of("sort", "Sort direction must be 'asc' or 'desc'."));
            }
        }
        Sort.Order primary = new Sort.Order(direction, field);
        if ("budgetMaxAmount".equals(field)) {
            primary = primary.nullsLast();
        }
        return Sort.by(primary, Sort.Order.desc("id"));
    }
}
