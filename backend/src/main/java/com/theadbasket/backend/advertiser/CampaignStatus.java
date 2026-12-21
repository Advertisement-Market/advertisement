package com.theadbasket.backend.advertiser;

/**
 * Lifecycle status of an advertiser {@link CampaignBrief}.
 *
 * <p>Transitions into {@link #ACTIVE}, {@link #SCHEDULED}, and {@link #COMPLETED}
 * are reserved for future admin/ops review workflows.
 */
public enum CampaignStatus {
    DRAFT,
    PENDING_REVIEW,
    ACTIVE,
    SCHEDULED,
    COMPLETED,
    CANCELLED;

    public boolean isEditable() {
        return this == DRAFT || this == PENDING_REVIEW || this == SCHEDULED;
    }

    public boolean isCancellable() {
        return this == PENDING_REVIEW || this == SCHEDULED || this == ACTIVE;
    }

    /**
     * Computes the next status after an edit request.
     *
     * <ul>
     *   <li>{@code DRAFT} with {@code submit == true} promotes to {@code PENDING_REVIEW}.</li>
     *   <li>{@code DRAFT} with {@code submit != true} remains {@code DRAFT}.</li>
     *   <li>{@code PENDING_REVIEW} remains {@code PENDING_REVIEW} (never demotes on {@code submit == false}).</li>
     *   <li>{@code SCHEDULED} resets to {@code PENDING_REVIEW} so edits cannot bypass re-review.</li>
     * </ul>
     */
    public CampaignStatus afterEdit(boolean submit) {
        return switch (this) {
            case DRAFT -> submit ? PENDING_REVIEW : DRAFT;
            case PENDING_REVIEW, SCHEDULED -> PENDING_REVIEW;
            case ACTIVE, COMPLETED, CANCELLED -> throw new IllegalStateException(
                    "Campaign in status " + this + " is not editable");
        };
    }
}
