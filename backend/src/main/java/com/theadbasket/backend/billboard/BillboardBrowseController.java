package com.theadbasket.backend.billboard;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.billboard.dto.MarketplaceBillboardDetail;
import com.theadbasket.backend.billboard.dto.MarketplaceBillboardSummary;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.web.PageResponse;
import com.theadbasket.backend.security.AuthenticatedUser;

/**
 * Public read-only marketplace endpoints for discovering and inspecting ACTIVE billboards.
 * Permitted for anonymous GET requests under {@code /api/billboards/**} in {@code SecurityConfig}.
 */
@RestController
@RequestMapping("/api/billboards")
public class BillboardBrowseController {

    private static final int DEFAULT_SIZE = 12;
    private static final int MAX_SIZE = 50;
    private static final Set<String> ALLOWED_SORT_FIELDS =
            Set.of("createdAt", "startPrice", "widthFt", "minBookingDays");

    private final BillboardBrowseService browseService;

    public BillboardBrowseController(BillboardBrowseService browseService) {
        this.browseService = browseService;
    }

    @GetMapping
    public PageResponse<MarketplaceBillboardSummary> browse(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String trafficType,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate availableFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate availableTo,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "" + DEFAULT_SIZE) int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, MAX_SIZE));
        Pageable pageable = PageRequest.of(safePage, safeSize, parseSort(sort));

        return browseService.browseActiveBillboards(
                q,
                city,
                type,
                trafficType,
                minPrice,
                maxPrice,
                availableFrom,
                availableTo,
                pageable,
                principal != null ? principal.id() : null,
                principal != null ? principal.role() : null
        );
    }

    @GetMapping("/cities")
    public List<String> getCities() {
        return browseService.getActiveCities();
    }

    @GetMapping("/{id}")
    public MarketplaceBillboardDetail getDetail(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return browseService.getActiveBillboardDetail(
                id,
                principal != null ? principal.id() : null,
                principal != null ? principal.role() : null
        );
    }

    static Sort parseSort(String sortParam) {
        if (sortParam == null || sortParam.isBlank()) {
            return Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
        }
        String[] parts = sortParam.split(",", 2);
        String property = parts[0].trim();
        if (!ALLOWED_SORT_FIELDS.contains(property)) {
            throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
        }
        Sort.Direction direction = parts.length > 1 && "asc".equalsIgnoreCase(parts[1].trim())
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;
        // Always include id as a deterministic tiebreaker so pagination never skips or repeats rows.
        return Sort.by(
                new Sort.Order(direction, property),
                new Sort.Order(direction, "id")
        );
    }
}
