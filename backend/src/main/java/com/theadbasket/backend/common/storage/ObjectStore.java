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
     * Readable byte-range slice returned by {@link #getRange(String, long, Long)}.
     * Callers are responsible for closing {@link #stream()}.
     */
    record StoredObjectRange(
            InputStream stream,
            String contentType,
            long start,
            long end,
            long totalLength) {

        public long contentLength() {
            return end - start + 1;
        }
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
     * Opens a byte range {@code [start, endInclusive]} (clamped to object size) for streaming read,
     * returning {@link Optional#empty()} if the object is absent. Pass {@code null} for
     * {@code endInclusive} to read through the end of the object.
     *
     * <p>Implementations should seek directly without reading preceding bytes when supported.
     */
    default Optional<StoredObjectRange> getRange(String key, long start, Long endInclusive) {
        return get(key).map(obj -> {
            long total = obj.contentLength();
            long clampedStart = Math.max(0, start);
            long clampedEnd = endInclusive == null ? total - 1 : Math.min(endInclusive, total - 1);
            if (clampedStart >= total || clampedEnd < clampedStart) {
                try {
                    obj.stream().close();
                } catch (Exception ignored) {
                }
                throw new IllegalArgumentException("Range not satisfiable");
            }
            long length = clampedEnd - clampedStart + 1;
            try {
                obj.stream().skipNBytes(clampedStart);
            } catch (Exception e) {
                try {
                    obj.stream().close();
                } catch (Exception ignored) {
                }
                throw new IllegalStateException("Failed to seek object range", e);
            }
            InputStream bounded = new BoundedInputStream(obj.stream(), length);
            return new StoredObjectRange(bounded, obj.contentType(), clampedStart, clampedEnd, total);
        });
    }

    /**
     * Lightweight bounded stream wrapper so byte-range responses never over-read.
     */
    final class BoundedInputStream extends InputStream {
        private final InputStream delegate;
        private long remaining;

        public BoundedInputStream(InputStream delegate, long remaining) {
            this.delegate = delegate;
            this.remaining = remaining;
        }

        @Override
        public int read() throws java.io.IOException {
            if (remaining <= 0) return -1;
            int b = delegate.read();
            if (b != -1) remaining--;
            return b;
        }

        @Override
        public int read(byte[] b, int off, int len) throws java.io.IOException {
            if (remaining <= 0) return -1;
            int toRead = (int) Math.min(len, remaining);
            int n = delegate.read(b, off, toRead);
            if (n > 0) remaining -= n;
            return n;
        }

        @Override
        public void close() throws java.io.IOException {
            delegate.close();
        }
    }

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
