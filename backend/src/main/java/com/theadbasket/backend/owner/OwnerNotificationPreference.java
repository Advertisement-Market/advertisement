package com.theadbasket.backend.owner;

import java.time.Instant;

import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

/**
 * Per-owner notification channel preferences — one row per {@link OwnerProfile}.
 *
 * <p>Rows are created lazily: the read path returns in-memory defaults when no row exists, and the
 * update path upserts. Defaults mirror the {@code V12} DDL (first three on, weekly digest off).
 */
@Entity
@Table(name = "owner_notification_preferences")
@EntityListeners(AuditingEntityListener.class)
public class OwnerNotificationPreference {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false, unique = true)
    private OwnerProfile owner;

    @Column(name = "new_quote_requests", nullable = false)
    private boolean newQuoteRequests = true;

    @Column(name = "tender_board_matches", nullable = false)
    private boolean tenderBoardMatches = true;

    @Column(name = "payment_confirmations", nullable = false)
    private boolean paymentConfirmations = true;

    @Column(name = "weekly_digest", nullable = false)
    private boolean weeklyDigest = false;

    @CreatedDate
    @Column(name = "created_ts", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_ts", nullable = false)
    private Instant updatedAt;

    public Long getId() {
        return id;
    }

    public OwnerProfile getOwner() {
        return owner;
    }

    public void setOwner(OwnerProfile owner) {
        this.owner = owner;
    }

    public boolean isNewQuoteRequests() {
        return newQuoteRequests;
    }

    public void setNewQuoteRequests(boolean newQuoteRequests) {
        this.newQuoteRequests = newQuoteRequests;
    }

    public boolean isTenderBoardMatches() {
        return tenderBoardMatches;
    }

    public void setTenderBoardMatches(boolean tenderBoardMatches) {
        this.tenderBoardMatches = tenderBoardMatches;
    }

    public boolean isPaymentConfirmations() {
        return paymentConfirmations;
    }

    public void setPaymentConfirmations(boolean paymentConfirmations) {
        this.paymentConfirmations = paymentConfirmations;
    }

    public boolean isWeeklyDigest() {
        return weeklyDigest;
    }

    public void setWeeklyDigest(boolean weeklyDigest) {
        this.weeklyDigest = weeklyDigest;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
