package com.theadbasket.backend.advertiser;

import java.util.Collection;
import java.util.Optional;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.theadbasket.backend.owner.BillboardStatus;

public interface SavedBillboardRepository extends JpaRepository<SavedBillboard, Long> {

    @EntityGraph(attributePaths = {"listing", "listing.address"})
    Page<SavedBillboard> findByUserIdAndListingStatusOrderByCreatedAtDesc(
            Long userId, BillboardStatus status, Pageable pageable);

    @Query("""
        SELECT sb.listing.id
        FROM SavedBillboard sb
        WHERE sb.user.id = :userId
          AND sb.listing.id IN :listingIds
        """)
    Set<Long> findListingIdsByUserIdAndListingIdIn(
            @Param("userId") Long userId, @Param("listingIds") Collection<Long> listingIds);

    boolean existsByUserIdAndListingId(Long userId, Long listingId);

    Optional<SavedBillboard> findByUserIdAndListingId(Long userId, Long listingId);

    long countByUserIdAndListingStatus(Long userId, BillboardStatus status);

    void deleteByUserIdAndListingId(Long userId, Long listingId);

    /**
     * Atomic idempotent insert portable across PostgreSQL and H2 {@code MODE=PostgreSQL}.
     * Omits the conflict target column list because H2 rejects {@code ON CONFLICT (cols)}.
     * Returns {@code 1} when newly inserted, or {@code 0} when already shortlisted.
     */
    @Modifying
    @Query(
            value = """
                INSERT INTO saved_billboards (user_id, listing_id, created_ts)
                VALUES (:userId, :listingId, CURRENT_TIMESTAMP)
                ON CONFLICT DO NOTHING
                """,
            nativeQuery = true)
    int insertIgnoreDuplicate(@Param("userId") Long userId, @Param("listingId") Long listingId);
}
