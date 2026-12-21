package com.theadbasket.backend.common.storage;

import java.io.InputStream;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * Storage-agnostic object storage port. Implementations encapsulate all backend-specific I/O
 * (local filesystem, S3, GCS, etc.) so callers never depend on {@code java.nio.file.Path}.
 */
public interface ObjectStore {

    /**
     * Readable object payload and metadata returned by {@link #get(String)}.
     * Callers are responsible for closing {@link #stream()}.
     */
    record StoredObject(InputStream stream, String contentType, long contentLength) {
    }

    /**
     * Lightweight summary of a stored object returned by {@link #list(String)}.
     */
    record StoredObjectSummary(String key, Instant lastModified) {
    }

    /**
     * Persists the bytes from {@code inputStream} under {@code key}, returning the number of bytes written.
     */
    long put(String key, InputStream inputStream, long contentLength, String contentType);

    /**
     * Opens an existing object for streaming read, or {@link Optional#empty()} if absent.
     */
    Optional<StoredObject> get(String key);

    /**
     * Deletes the object at {@code key} if present, throwing on failure.
     */
    void delete(String key);

    /**
     * Deletes all objects (and empty directories on local disk) under {@code prefix}.
     */
    void deletePrefix(String prefix);

    /**
     * Lists non-symlink objects under {@code prefix} with their relative keys (forward-slash
     * separated) and last-modified timestamps. Returns an empty list if the prefix does not exist.
     */
    List<StoredObjectSummary> list(String prefix);
}
