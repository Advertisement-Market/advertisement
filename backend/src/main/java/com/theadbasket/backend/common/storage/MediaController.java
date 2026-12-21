package com.theadbasket.backend.common.storage;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRange;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.theadbasket.backend.common.storage.local.LocalObjectStore;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Streams public media assets under {@code /api/media/**} from the configured {@link ObjectStore},
 * with HTTP {@code Range} ({@code 206 Partial Content}) support for {@code <video>} playback and
 * seeking (including Safari/iOS).
 *
 * <p>Private documents under {@code documents/} and {@code private/} are denied by
 * {@code SecurityConfig} and defensively rejected here (including leading-slash and backslash
 * variants).
 */
@RestController
@RequestMapping("/api/media")
public class MediaController {

    private static final String MEDIA_PREFIX = "/api/media/";
    private static final String PRIVATE_DOCUMENTS_PREFIX = "documents/";
    private static final String PRIVATE_PREFIX = "private/";

    private final ObjectStore objectStore;

    public MediaController(ObjectStore objectStore) {
        this.objectStore = objectStore;
    }

    @GetMapping("/**")
    public ResponseEntity<Resource> serveMedia(
            HttpServletRequest request,
            @RequestHeader(value = HttpHeaders.RANGE, required = false) String rangeHeader) {
        String uri = request.getRequestURI();
        int idx = uri.indexOf(MEDIA_PREFIX);
        if (idx < 0) {
            return ResponseEntity.notFound().build();
        }
        String key = uri.substring(idx + MEDIA_PREFIX.length());
        if (isRejectedKey(key)) {
            return ResponseEntity.notFound().build();
        }

        if (rangeHeader != null && !rangeHeader.isBlank()) {
            return serveRange(key, rangeHeader);
        }

        return objectStore.get(key)
                .map(stored -> {
                    String contentType = stored.contentType() != null
                            ? stored.contentType()
                            : MediaType.APPLICATION_OCTET_STREAM_VALUE;
                    return ResponseEntity.ok()
                            .cacheControl(CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic())
                            .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                            .header(HttpHeaders.CONTENT_TYPE, contentType)
                            .header(HttpHeaders.CONTENT_LENGTH, String.valueOf(stored.contentLength()))
                            .header("X-Content-Type-Options", "nosniff")
                            .header("Content-Security-Policy", "default-src 'none'; sandbox")
                            .<Resource>body(new InputStreamResource(stored.stream()));
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private ResponseEntity<Resource> serveRange(String key, String rangeHeader) {
        List<HttpRange> ranges;
        try {
            ranges = HttpRange.parseRanges(rangeHeader);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .build();
        }
        if (ranges.isEmpty()) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .build();
        }

        HttpRange range = ranges.getFirst();
        long start;
        Long endInclusive;
        // Parse explicit start/end from single byte-range header without requiring total length upfront
        String spec = rangeHeader.trim();
        if (spec.startsWith("bytes=") && !spec.contains(",")) {
            String[] parts = spec.substring("bytes=".length()).split("-", -1);
            if (parts.length == 2 && !parts[0].isBlank()) {
                start = Long.parseLong(parts[0].trim());
                endInclusive = parts[1].isBlank() ? null : Long.parseLong(parts[1].trim());
            } else {
                // Suffix range (e.g. bytes=-500): resolve against total length via get()
                Optional<ObjectStore.StoredObject> full = objectStore.get(key);
                if (full.isEmpty()) {
                    return ResponseEntity.notFound().build();
                }
                long total = full.get().contentLength();
                try {
                    full.get().stream().close();
                } catch (Exception ignored) {
                }
                start = range.getRangeStart(total);
                endInclusive = range.getRangeEnd(total);
            }
        } else {
            Optional<ObjectStore.StoredObject> full = objectStore.get(key);
            if (full.isEmpty()) {
                return ResponseEntity.notFound().build();
            }
            long total = full.get().contentLength();
            try {
                full.get().stream().close();
            } catch (Exception ignored) {
            }
            start = range.getRangeStart(total);
            endInclusive = range.getRangeEnd(total);
        }

        try {
            return objectStore.getRange(key, start, endInclusive)
                    .map(r -> {
                        String contentType = r.contentType() != null
                                ? r.contentType()
                                : MediaType.APPLICATION_OCTET_STREAM_VALUE;
                        return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                                .cacheControl(CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic())
                                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                                .header(HttpHeaders.CONTENT_TYPE, contentType)
                                .header(HttpHeaders.CONTENT_LENGTH, String.valueOf(r.contentLength()))
                                .header(HttpHeaders.CONTENT_RANGE,
                                        "bytes " + r.start() + "-" + r.end() + "/" + r.totalLength())
                                .header("X-Content-Type-Options", "nosniff")
                                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                                .<Resource>body(new InputStreamResource(r.stream()));
                    })
                    .orElseGet(() -> ResponseEntity.notFound().build());
        } catch (LocalObjectStore.RangeNotSatisfiableException ex) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */" + ex.totalLength())
                    .build();
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .build();
        }
    }

    private static boolean isRejectedKey(String key) {
        return key.isBlank()
                || key.startsWith("/")
                || key.contains("\\")
                || key.contains("\0")
                || key.equals("documents")
                || key.startsWith(PRIVATE_DOCUMENTS_PREFIX)
                || key.equals("private")
                || key.startsWith(PRIVATE_PREFIX)
                || key.contains("..");
    }
}
