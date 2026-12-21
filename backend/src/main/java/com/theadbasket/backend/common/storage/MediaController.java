package com.theadbasket.backend.common.storage;

import java.util.concurrent.TimeUnit;

import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Streams public media assets under {@code /api/media/**} from the configured {@link ObjectStore}.
 *
 * <p>Private legal documents under {@code /api/media/documents/**} are denied by
 * {@code SecurityConfig} and defensively rejected here as well.
 */
@RestController
@RequestMapping("/api/media")
public class MediaController {

    private static final String MEDIA_PREFIX = "/api/media/";
    private static final String PRIVATE_DOCUMENTS_PREFIX = "documents/";

    private final ObjectStore objectStore;

    public MediaController(ObjectStore objectStore) {
        this.objectStore = objectStore;
    }

    @GetMapping("/**")
    public ResponseEntity<Resource> serveMedia(HttpServletRequest request) {
        String uri = request.getRequestURI();
        int idx = uri.indexOf(MEDIA_PREFIX);
        if (idx < 0) {
            return ResponseEntity.notFound().build();
        }
        String key = uri.substring(idx + MEDIA_PREFIX.length());
        if (key.isBlank() || key.startsWith(PRIVATE_DOCUMENTS_PREFIX) || key.contains("..")) {
            return ResponseEntity.notFound().build();
        }

        return objectStore.get(key)
                .map(stored -> {
                    String contentType = stored.contentType() != null
                            ? stored.contentType()
                            : MediaType.APPLICATION_OCTET_STREAM_VALUE;
                    return ResponseEntity.ok()
                            .cacheControl(CacheControl.maxAge(1, TimeUnit.DAYS).cachePublic())
                            .header(HttpHeaders.CONTENT_TYPE, contentType)
                            .header(HttpHeaders.CONTENT_LENGTH, String.valueOf(stored.contentLength()))
                            .header("X-Content-Type-Options", "nosniff")
                            .header("Content-Security-Policy", "default-src 'none'; sandbox")
                            .<Resource>body(new InputStreamResource(stored.stream()));
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
