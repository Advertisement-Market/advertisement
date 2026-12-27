package com.theadbasket.backend.advertiser;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CampaignBriefRepository extends JpaRepository<CampaignBrief, Long> {

    List<CampaignBrief> findByUserId(Long userId);

    @EntityGraph(attributePaths = "agencyPreferences")
    Optional<CampaignBrief> findByIdAndUserId(Long id, Long userId);

    /**
     * Paginated campaign brief search scoped to the owner.
     * Intentionally omits {@code @EntityGraph} on the lazy {@code agencyPreferences}
     * collection to avoid Hibernate in-memory pagination ({@code HHH000104}).
     * Callers must escape {@code \}, {@code %}, and {@code _} in {@code pattern}.
     */
    @Query("""
            SELECT b FROM CampaignBrief b
            WHERE b.user.id = :userId
              AND (:status IS NULL OR b.status = :status)
              AND (
                    :pattern IS NULL
                    OR LOWER(b.title) LIKE :pattern ESCAPE '\\'
                    OR LOWER(COALESCE(b.targetLocation, '')) LIKE :pattern ESCAPE '\\'
              )
            """)
    Page<CampaignBrief> searchByUser(
            @Param("userId") Long userId,
            @Param("status") CampaignStatus status,
            @Param("pattern") String pattern,
            Pageable pageable);

    @Query("""
            SELECT b.status AS status, COUNT(b) AS total
            FROM CampaignBrief b
            WHERE b.user.id = :userId
            GROUP BY b.status
            """)
    List<StatusCount> countByUserIdGroupedByStatus(@Param("userId") Long userId);

    @Query("SELECT b.id FROM CampaignBrief b WHERE b.id IN :ids")
    Set<Long> findExistingIds(@Param("ids") Collection<Long> ids);

    /**
     * Top campaign briefs for the Overview card: ACTIVE campaigns first, then most recently
     * updated (falling back to createdAt for legacy null updatedAt) with id tiebreaker.
     */
    @Query("""
            SELECT b FROM CampaignBrief b
            WHERE b.user.id = :userId
            ORDER BY
              CASE WHEN b.status = com.theadbasket.backend.advertiser.CampaignStatus.ACTIVE THEN 0 ELSE 1 END ASC,
              COALESCE(b.updatedAt, b.createdAt) DESC,
              b.id DESC
            """)
    List<CampaignBrief> findRecentForOverview(@Param("userId") Long userId, Pageable pageable);

    interface StatusCount {
        CampaignStatus getStatus();

        long getTotal();
    }
}
