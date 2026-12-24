package com.theadbasket.backend.common.storage.local;

import java.io.IOException;
import java.io.InputStream;
import java.nio.channels.Channels;
import java.nio.channels.SeekableByteChannel;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.storage.ObjectStore;

/**
 * Local filesystem implementation of {@link ObjectStore}. This is the only class in the backend
 * allowed to perform {@code java.nio.file.*} operations for uploaded media assets.
 */
@Component
public class LocalObjectStore implements ObjectStore {

    private static final Logger log = LoggerFactory.getLogger(LocalObjectStore.class);

    private final Path rootDir;

    @Autowired
    public LocalObjectStore(
            @Value("${app.storage.local.root-dir:${app.storage.upload-dir:./uploads}}") String rootDir) {
        this.rootDir = Paths.get(rootDir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.rootDir);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to create root upload directory: " + this.rootDir, e);
        }
    }

    @Override
    public long put(String key, InputStream inputStream, long contentLength, String contentType) {
        Path target = resolveSafe(key);
        try {
            Path parent = target.getParent();
            if (parent != null) {
                Files.createDirectories(parent);
            }
            if (Files.isSymbolicLink(target)) {
                throw new BadRequestException(ErrorCode.INVALID_FILE, "Refusing to write to symbolic link");
            }
            return Files.copy(inputStream, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            try {
                Files.deleteIfExists(target);
            } catch (IOException ignored) {
            }
            throw new IllegalStateException("Failed to store object at " + key, e);
        }
    }

    @Override
    public Optional<StoredObject> get(String key) {
        Path target = resolveSafe(key);
        if (Files.isSymbolicLink(target) || !Files.isRegularFile(target, LinkOption.NOFOLLOW_LINKS)) {
            return Optional.empty();
        }
        try {
            long size = Files.size(target);
            String probedType = Files.probeContentType(target);
            InputStream stream = Files.newInputStream(target, LinkOption.NOFOLLOW_LINKS);
            return Optional.of(new StoredObject(stream, probedType, size));
        } catch (IOException e) {
            log.warn("Failed to open stored object {}: {}", key, e.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public Optional<StoredObjectRange> getRange(String key, long start, Long endInclusive) {
        Path target = resolveSafe(key);
        if (Files.isSymbolicLink(target) || !Files.isRegularFile(target, LinkOption.NOFOLLOW_LINKS)) {
            return Optional.empty();
        }
        try {
            long total = Files.size(target);
            long clampedStart = Math.max(0, start);
            long clampedEnd = endInclusive == null ? total - 1 : Math.min(endInclusive, total - 1);
            if (clampedStart >= total || clampedEnd < clampedStart) {
                throw new RangeNotSatisfiableException(total);
            }
            String probedType = Files.probeContentType(target);
            SeekableByteChannel channel = Files.newByteChannel(target, StandardOpenOption.READ, LinkOption.NOFOLLOW_LINKS);
            channel.position(clampedStart);
            InputStream stream = new BoundedInputStream(Channels.newInputStream(channel), clampedEnd - clampedStart + 1);
            return Optional.of(new StoredObjectRange(stream, probedType, clampedStart, clampedEnd, total));
        } catch (IOException e) {
            log.warn("Failed to open byte range for {}: {}", key, e.getMessage());
            return Optional.empty();
        }
    }

    /** Thrown when a requested byte range falls outside the object's size. */
    public static final class RangeNotSatisfiableException extends RuntimeException {
        private final long totalLength;

        public RangeNotSatisfiableException(long totalLength) {
            super("Range not satisfiable");
            this.totalLength = totalLength;
        }

        public long totalLength() {
            return totalLength;
        }
    }

    @Override
    public void delete(String key) {
        Path target = resolveSafe(key);
        try {
            Files.deleteIfExists(target);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to delete object at " + key, e);
        }
    }

    @Override
    public void deletePrefix(String prefix) {
        Path dir = resolveSafe(prefix);
        if (Files.isSymbolicLink(dir) || !Files.exists(dir, LinkOption.NOFOLLOW_LINKS)) {
            return;
        }
        try {
            List<Path> paths;
            try (var stream = Files.walk(dir)) {
                paths = stream.sorted(Comparator.reverseOrder()).toList();
            }
            for (Path p : paths) {
                try {
                    Files.deleteIfExists(p);
                } catch (IOException ignored) {
                }
            }
        } catch (IOException e) {
            log.warn("Failed to delete prefix {}: {}", prefix, e.getMessage());
        }
    }

    @Override
    public List<StoredObjectSummary> list(String prefix) {
        Path base = resolveSafe(prefix);
        if (Files.isSymbolicLink(base) || !Files.isDirectory(base, LinkOption.NOFOLLOW_LINKS)) {
            return List.of();
        }
        List<StoredObjectSummary> results = new ArrayList<>();
        try (var stream = Files.walk(base)) {
            for (Path entry : (Iterable<Path>) stream::iterator) {
                if (entry.equals(base) || Files.isSymbolicLink(entry)) {
                    continue;
                }
                if (Files.isRegularFile(entry, LinkOption.NOFOLLOW_LINKS)) {
                    try {
                        String relativeKey = rootDir.relativize(entry).toString().replace('\\', '/');
                        Instant lastModified = Files.getLastModifiedTime(entry, LinkOption.NOFOLLOW_LINKS).toInstant();
                        results.add(new StoredObjectSummary(relativeKey, lastModified));
                    } catch (IOException e) {
                        log.warn("Could not read metadata for {}: {}", entry, e.getMessage());
                    }
                } else if (Files.isDirectory(entry, LinkOption.NOFOLLOW_LINKS) && entry.getParent().equals(base)) {
                    // Emit top-level child directory entries only when empty so orphaned empty directories are still visible to cleanup.
                    try (var children = Files.list(entry)) {
                        if (children.findFirst().isEmpty()) {
                            String relativeKey = rootDir.relativize(entry).toString().replace('\\', '/') + "/";
                            Instant lastModified = Files.getLastModifiedTime(entry, LinkOption.NOFOLLOW_LINKS).toInstant();
                            results.add(new StoredObjectSummary(relativeKey, lastModified));
                        }
                    } catch (IOException e) {
                        log.warn("Could not read directory metadata for {}: {}", entry, e.getMessage());
                    }
                }
            }
        } catch (IOException e) {
            log.warn("Failed to list objects under prefix '{}': {}", prefix, e.getMessage());
        }
        return results;
    }

    private Path resolveSafe(String key) {
        if (key == null || key.isBlank()) {
            throw new BadRequestException(ErrorCode.INVALID_FILE, "Storage key cannot be blank");
        }
        String normalizedInput = key.replace('\\', '/');
        if (normalizedInput.startsWith("/") || normalizedInput.contains("\0")) {
            throw new BadRequestException(ErrorCode.INVALID_FILE, "Invalid storage key");
        }
        Path candidate = rootDir.resolve(normalizedInput).normalize();
        if (!candidate.startsWith(rootDir)) {
            throw new BadRequestException(ErrorCode.INVALID_FILE, "Directory traversal detected");
        }
        return candidate;
    }
}
