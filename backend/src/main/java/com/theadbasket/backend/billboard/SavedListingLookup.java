package com.theadbasket.backend.billboard;

import java.util.Collection;
import java.util.Set;

/**
 * Port allowing the public {@code billboard} package to check which listings an advertiser
 * has shortlisted without depending on {@code com.theadbasket.backend.advertiser}.
 */
public interface SavedListingLookup {

    Set<Long> findSavedListingIds(Long userId, Collection<Long> listingIds);

    boolean isSaved(Long userId, Long listingId);
}
