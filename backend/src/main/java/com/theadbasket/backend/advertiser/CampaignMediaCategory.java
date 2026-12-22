package com.theadbasket.backend.advertiser;

/**
 * Supported media and document categories for a {@link CampaignBrief}.
 */
public enum CampaignMediaCategory {
    IMAGES(false, StorageKind.IMAGE),
    PRODUCT_BROCHURE(true, StorageKind.DOCUMENT),
    BRAND_GUIDELINES(true, StorageKind.DOCUMENT),
    VIDEO(false, StorageKind.VIDEO),
    DESIGN_FILES(true, StorageKind.DOCUMENT),
    ADDITIONAL_DOCS(true, StorageKind.DOCUMENT);

    public enum StorageKind {
        IMAGE,
        VIDEO,
        DOCUMENT
    }

    private final boolean isPrivate;
    private final StorageKind storageKind;

    CampaignMediaCategory(boolean isPrivate, StorageKind storageKind) {
        this.isPrivate = isPrivate;
        this.storageKind = storageKind;
    }

    public boolean isPrivate() {
        return isPrivate;
    }

    public StorageKind storageKind() {
        return storageKind;
    }
}
