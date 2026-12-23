package com.theadbasket.backend.advertiser;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

/**
 * Uploaded media or document attached to an {@link AdvertiserProfile}.
 */
@Entity
@Table(name = "advertiser_media")
public class AdvertiserMedia {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "profile_id", nullable = false)
    private AdvertiserProfile profile;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private AdvertiserMediaCategory category;

    @Column(name = "storage_key", nullable = false, length = 300)
    private String storageKey;

    @Column(name = "upload_id", nullable = false, length = 64)
    private String uploadId;

    @Column(name = "original_name", nullable = false, length = 255)
    private String originalName;

    @Column(name = "content_type", nullable = false, length = 100)
    private String contentType;

    @Column(name = "file_size_bytes", nullable = false)
    private long fileSizeBytes;

    @Column(name = "is_private", nullable = false)
    private boolean isPrivate;

    @Column(name = "created_ts", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public AdvertiserProfile getProfile() {
        return profile;
    }

    public void setProfile(AdvertiserProfile profile) {
        this.profile = profile;
    }

    public AdvertiserMediaCategory getCategory() {
        return category;
    }

    public void setCategory(AdvertiserMediaCategory category) {
        this.category = category;
    }

    public String getStorageKey() {
        return storageKey;
    }

    public void setStorageKey(String storageKey) {
        this.storageKey = storageKey;
    }

    public String getUploadId() {
        return uploadId;
    }

    public void setUploadId(String uploadId) {
        this.uploadId = uploadId;
    }

    public String getOriginalName() {
        return originalName;
    }

    public void setOriginalName(String originalName) {
        this.originalName = originalName;
    }

    public String getContentType() {
        return contentType;
    }

    public void setContentType(String contentType) {
        this.contentType = contentType;
    }

    public long getFileSizeBytes() {
        return fileSizeBytes;
    }

    public void setFileSizeBytes(long fileSizeBytes) {
        this.fileSizeBytes = fileSizeBytes;
    }

    public boolean isPrivate() {
        return isPrivate;
    }

    public void setPrivate(boolean isPrivate) {
        this.isPrivate = isPrivate;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
