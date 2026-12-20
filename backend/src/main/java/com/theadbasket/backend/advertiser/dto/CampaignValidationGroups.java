package com.theadbasket.backend.advertiser.dto;

import jakarta.validation.groups.Default;

/**
 * Bean Validation groups for {@link CampaignBriefUpsertRequest}.
 *
 * <p>Both {@link Draft} and {@link Submit} extend {@link Default} so length limits
 * and sanitization constraints always execute regardless of target status.
 */
public final class CampaignValidationGroups {

    public interface Draft extends Default {
    }

    public interface Submit extends Default {
    }

    public interface Update {
    }

    private CampaignValidationGroups() {
    }
}
