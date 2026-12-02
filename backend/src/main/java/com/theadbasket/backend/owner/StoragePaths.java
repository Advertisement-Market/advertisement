package com.theadbasket.backend.owner;

/**
 * Shared relative storage directory prefixes for billboard gallery media and private legal documents.
 */
public final class StoragePaths {

    public static final String BILLBOARDS_ROOT = "billboards";
    public static final String DOCUMENTS_ROOT = "documents";
    public static final String BILLBOARDS_PREFIX = BILLBOARDS_ROOT + "/";
    public static final String DOCUMENTS_PREFIX = DOCUMENTS_ROOT + "/";

    private StoragePaths() {
    }

    public static String billboardsDir(Long listingId) {
        return BILLBOARDS_PREFIX + listingId;
    }

    public static String documentsDir(Long listingId) {
        return DOCUMENTS_PREFIX + listingId;
    }
}
