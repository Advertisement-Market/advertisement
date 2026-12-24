package com.theadbasket.backend.common.storage;

import java.util.Optional;

import org.springframework.web.multipart.MultipartFile;

/**
 * Storage abstraction for persisting, reading, and removing user-uploaded assets.
 */
public interface FileStorageService {

    /**
     * Stored asset metadata.
     */
    record StoredFile(
            String storageKey,
            String originalName,
            String contentType,
            long fileSizeBytes,
            Integer width,
            Integer height
    ) {
    }

    /**
     * Sanitizes, checks dimensions, rotates by EXIF, downscales, and writes photo asset.
     */
    StoredFile storeImage(String subDirectory, MultipartFile file, String preferredFilename);

    /**
     * Validates MP4 container magic bytes and size, then streams video asset to disk.
     */
    StoredFile storeVideo(String subDirectory, MultipartFile file, String preferredFilename);

    /**
     * Validates the MIME type (PDF, JPEG or PNG) and size from the content bytes, then streams
     * the document to disk as-is (no image re-encoding, resizing or EXIF processing). Intended
     * for private legal/verification documents up to 20MB.
     */
    StoredFile storeDocument(String subDirectory, MultipartFile file, String preferredFilename);

    /**
     * Deletes the file at storageKey, throwing if deletion fails.
     */
    void delete(String storageKey);

    /**
     * Quietly deletes the file at storageKey, logging errors without throwing.
     */
    void deleteQuietly(String storageKey);

    /**
     * Deletes an entire directory recursively (e.g. on billboard deletion).
     */
    void deleteDirectory(String relativeDirectory);

    /**
     * Opens a stored asset for streaming read, or {@link Optional#empty()} if not found.
     */
    Optional<ObjectStore.StoredObject> open(String storageKey);
}
