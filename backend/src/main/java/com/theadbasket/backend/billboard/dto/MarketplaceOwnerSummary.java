package com.theadbasket.backend.billboard.dto;

/**
 * Public-safe owner summary exposed on marketplace billboard detail pages.
 * Never includes phone numbers, emails, GST, trade license numbers, or user IDs.
 */
public record MarketplaceOwnerSummary(String companyName) {
}
