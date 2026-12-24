package com.theadbasket.backend.advertiser;

/**
 * Supported media and document categories for a {@link CampaignBrief}.
 */
public enum CampaignMediaCategory {
    IMAGES(false, StorageKind.IMAGE, 10),
    PRODUCT_BROCHURE(true, StorageKind.DOCUMENT, 5),
    BRAND_GUIDELINES(true, StorageKind.DOCUMENT, 5),
    VIDEO(false, StorageKind.VIDEO, 3),
    DESIGN_FILES(true, StorageKind.DOCUMENT, 5),
    ADDITIONAL_DOCS(true, StorageKind.DOCUMENT, 5);

    public enum StorageKind {
        IMAGE,
        VIDEO,
        DOCUMENT
    }

    private final boolean isPrivate;
    private final StorageKind storageKind;
    private final int maxCount;

    CampaignMediaCategory(boolean isPrivate, StorageKind storageKind, int maxCount) {
        this.isPrivate = isPrivate;
        this.storageKind = storageKind;
        this.maxCount = maxCount;
    }

    public boolean isPrivate() {
        return isPrivate;
    }

    public StorageKind storageKind() {
        return storageKind;
    }

    public int maxCount() {
        return maxCount;
    }
}
