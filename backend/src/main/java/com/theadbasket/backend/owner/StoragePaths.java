package com.theadbasket.backend.owner;

/**
 * Shared relative storage directory prefixes for billboard gallery media and private legal documents.
 */
public final class StoragePaths {

    public static final String BILLBOARDS_PREFIX = "billboards/";
    public static final String DOCUMENTS_PREFIX = "documents/";

    private StoragePaths() {
    }

    public static String billboardsDir(Long listingId) {
        return BILLBOARDS_PREFIX + listingId;
    }

    public static String documentsDir(Long listingId) {
        return DOCUMENTS_PREFIX + listingId;
    }
}
