package com.theadbasket.backend.owner.dto;

import jakarta.validation.constraints.NotNull;

/**
 * Admin request to promote ({@code true}) or demote ({@code false}) a listing on the public
 * HomePage showcase. {@code featured} is required so an empty body is rejected rather than
 * silently treated as "unfeature".
 */
public record AdminFeaturedRequest(
        @NotNull(message = "featured is required.")
        Boolean featured) {
}
