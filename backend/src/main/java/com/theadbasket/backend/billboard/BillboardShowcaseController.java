package com.theadbasket.backend.billboard;

import java.util.List;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.billboard.dto.PublicShowcaseBillboardDto;

/**
 * Public (no sign-in) billboard showcase endpoints backing the HomePage. Permitted for anonymous
 * GET requests in {@code SecurityConfig} under {@code /api/billboards/**}.
 */
@RestController
@RequestMapping("/api/billboards")
public class BillboardShowcaseController {

    /** Short shared cache: the showcase changes only when listings are approved or curated. */
    static final String CACHE_CONTROL = "public, max-age=30, stale-while-revalidate=60";

    private final BillboardShowcaseService showcaseService;

    public BillboardShowcaseController(BillboardShowcaseService showcaseService) {
        this.showcaseService = showcaseService;
    }

    /**
     * Up to {@code limit} (default 4, clamped to 1..12) ACTIVE listings for the HomePage
     * "Featured" section — admin-featured first, then the newest.
     */
    @GetMapping("/featured")
    public ResponseEntity<List<PublicShowcaseBillboardDto>> getFeatured(
            @RequestParam(name = "limit", defaultValue = "" + BillboardShowcaseService.DEFAULT_LIMIT) int limit) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, CACHE_CONTROL)
                .body(showcaseService.getFeaturedListings(limit));
    }
}
