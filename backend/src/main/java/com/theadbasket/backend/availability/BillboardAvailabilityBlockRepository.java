package com.theadbasket.backend.availability;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Set;

@Repository
public interface BillboardAvailabilityBlockRepository extends JpaRepository<BillboardAvailabilityBlock, Long> {

    List<BillboardAvailabilityBlock> findByBillboardIdAndBlockTypeOrderByStartDateAsc(
            Long billboardId, AvailabilityBlockType blockType);

    /**
     * True when the owner has set at least one availability block of the given type on any of their
     * listings. Joins blocks (which carry only {@code billboardId}) to the owner's listings by id.
     */
    @Query("""
        SELECT CASE WHEN COUNT(b) > 0 THEN true ELSE false END
        FROM BillboardAvailabilityBlock b, com.theadbasket.backend.owner.BillboardListing l
        WHERE b.billboardId = l.id
          AND l.user.id = :userId
          AND b.blockType = :blockType
        """)
    boolean existsOwnerBlockForUser(
            @Param("userId") Long userId, @Param("blockType") AvailabilityBlockType blockType);

    @Query("""
        SELECT b FROM BillboardAvailabilityBlock b
        WHERE b.billboardId = :billboardId
          AND b.endDate >= :today
          AND (
            b.blockType = com.theadbasket.backend.availability.AvailabilityBlockType.CONFIRMED_BOOKING
            OR (
              b.blockType = com.theadbasket.backend.availability.AvailabilityBlockType.BOOKING_HOLD
              AND b.expiryTs IS NOT NULL
              AND b.expiryTs > :now
            )
          )
        ORDER BY b.startDate ASC, b.endDate ASC
        """)
    List<BillboardAvailabilityBlock> findOwnerActiveNonOwnerBlocks(
            @Param("billboardId") Long billboardId,
            @Param("today") LocalDate today,
            @Param("now") Instant now);

    @Query("""
        SELECT b FROM BillboardAvailabilityBlock b
        WHERE b.billboardId = :billboardId
          AND b.endDate >= :from AND b.startDate <= :to
          AND (
            b.blockType != com.theadbasket.backend.availability.AvailabilityBlockType.BOOKING_HOLD
            OR (b.expiryTs IS NOT NULL AND b.expiryTs > :now)
          )
        ORDER BY b.startDate ASC
        """)
    List<BillboardAvailabilityBlock> findPublicActiveBlocks(
            @Param("billboardId") Long billboardId,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to,
            @Param("now") Instant now);

    @Query("""
        SELECT b FROM BillboardAvailabilityBlock b
        WHERE b.billboardId = :billboardId
          AND b.startDate <= :endDate AND b.endDate >= :startDate
          AND (
            b.blockType != com.theadbasket.backend.availability.AvailabilityBlockType.BOOKING_HOLD
            OR (b.expiryTs IS NOT NULL AND b.expiryTs > :now)
          )
        ORDER BY b.startDate ASC
        """)
    List<BillboardAvailabilityBlock> findActiveOverlapping(
            @Param("billboardId") Long billboardId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
            @Param("now") Instant now);

    /**
     * Batch "booked today?" check for public listing cards: returns the ids (among
     * {@code listingIds}) that have a block covering {@code day} — an owner block, a confirmed
     * booking, or a booking hold that has not yet expired. Same visibility rules as
     * {@link #findPublicActiveBlocks}, evaluated for many listings in one query.
     */
    @Query("""
        SELECT DISTINCT b.billboardId FROM BillboardAvailabilityBlock b
        WHERE b.billboardId IN :listingIds
          AND b.startDate <= :day AND b.endDate >= :day
          AND (
            b.blockType != com.theadbasket.backend.availability.AvailabilityBlockType.BOOKING_HOLD
            OR (b.expiryTs IS NOT NULL AND b.expiryTs > :now)
          )
        """)
    Set<Long> findUnavailableListingIdsOnDate(
            @Param("listingIds") Collection<Long> listingIds,
            @Param("day") LocalDate day,
            @Param("now") Instant now);

    @Modifying
    @Query("DELETE FROM BillboardAvailabilityBlock b WHERE b.blockType = :holdType AND b.expiryTs <= :now")
    int deleteExpiredHolds(@Param("holdType") AvailabilityBlockType holdType, @Param("now") Instant now);
}
