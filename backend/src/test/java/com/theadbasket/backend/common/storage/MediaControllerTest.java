package com.theadbasket.backend.common.storage;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;

import com.theadbasket.backend.common.storage.local.LocalObjectStore;

class MediaControllerTest {

    private static final byte[] CONTENT = "0123456789abcdefghijklmnopqrstuvwxyz".substring(0, 26)
            .getBytes(StandardCharsets.UTF_8);

    @TempDir
    Path tempDir;

    private MediaController controller;

    @BeforeEach
    void setUp() {
        LocalObjectStore store = new LocalObjectStore(tempDir.toString());
        store.put("billboards/1/video.mp4", new ByteArrayInputStream(CONTENT), CONTENT.length, "video/mp4");
        store.put("documents/1/secret.pdf", new ByteArrayInputStream("secret".getBytes(StandardCharsets.UTF_8)), 6, "application/pdf");
        store.put("private/1/secret.pdf", new ByteArrayInputStream("secret".getBytes(StandardCharsets.UTF_8)), 6, "application/pdf");
        controller = new MediaController(store);
    }

    private static MockHttpServletRequest req(String uri) {
        return new MockHttpServletRequest("GET", uri);
    }

    @Test
    @DisplayName("Rejects leading-slash, backslash, documents, and private key bypass attempts with 404")
    void serveMedia_rejectsUnsafeAndPrivateKeys() {
        String[] blocked = {
            "/api/media/",
            "/api/media//documents/1/secret.pdf",
            "/api/media/documents",
            "/api/media/documents/1/secret.pdf",
            "/api/media/private",
            "/api/media/private/1/secret.pdf",
            "/api/media/documents\\1\\secret.pdf",
            "/api/media/billboards/../documents/1/secret.pdf"
        };
        for (String uri : blocked) {
            ResponseEntity<Resource> resp = controller.serveMedia(req(uri), null);
            assertThat(resp.getStatusCode()).as("URI %s", uri).isEqualTo(HttpStatus.NOT_FOUND);
        }
    }

    @Test
    @DisplayName("Full GET returns 200 OK with Accept-Ranges: bytes and security/cache headers")
    void serveMedia_fullGet_returns200WithAcceptRanges() throws IOException {
        ResponseEntity<Resource> resp = controller.serveMedia(req("/api/media/billboards/1/video.mp4"), null);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getHeaders().getFirst(HttpHeaders.ACCEPT_RANGES)).isEqualTo("bytes");
        assertThat(resp.getHeaders().getFirst("X-Content-Type-Options")).isEqualTo("nosniff");
        assertThat(resp.getHeaders().getFirst("Content-Security-Policy")).isEqualTo("default-src 'none'; sandbox");
        try (var in = resp.getBody().getInputStream()) {
            assertThat(in.readAllBytes()).isEqualTo(CONTENT);
        }
    }

    @Test
    @DisplayName("Range requests return 206 Partial Content with Content-Range and exact bytes")
    void serveMedia_rangeRequests_return206() throws IOException {
        ResponseEntity<Resource> r1 = controller.serveMedia(req("/api/media/billboards/1/video.mp4"), "bytes=0-9");
        assertThat(r1.getStatusCode()).isEqualTo(HttpStatus.PARTIAL_CONTENT);
        assertThat(r1.getHeaders().getFirst(HttpHeaders.CONTENT_RANGE)).isEqualTo("bytes 0-9/26");
        assertThat(r1.getHeaders().getContentLength()).isEqualTo(10);
        try (var in = r1.getBody().getInputStream()) {
            assertThat(new String(in.readAllBytes(), StandardCharsets.UTF_8)).isEqualTo("0123456789");
        }

        ResponseEntity<Resource> r2 = controller.serveMedia(req("/api/media/billboards/1/video.mp4"), "bytes=20-");
        assertThat(r2.getStatusCode()).isEqualTo(HttpStatus.PARTIAL_CONTENT);
        assertThat(r2.getHeaders().getFirst(HttpHeaders.CONTENT_RANGE)).isEqualTo("bytes 20-25/26");
        try (var in = r2.getBody().getInputStream()) {
            assertThat(new String(in.readAllBytes(), StandardCharsets.UTF_8)).isEqualTo("klmnop");
        }

        ResponseEntity<Resource> r3 = controller.serveMedia(req("/api/media/billboards/1/video.mp4"), "bytes=-6");
        assertThat(r3.getStatusCode()).isEqualTo(HttpStatus.PARTIAL_CONTENT);
        assertThat(r3.getHeaders().getFirst(HttpHeaders.CONTENT_RANGE)).isEqualTo("bytes 20-25/26");
    }

    @Test
    @DisplayName("Out-of-bounds Range returns 416 with Content-Range bytes */total")
    void serveMedia_invalidRange_returns416() {
        ResponseEntity<Resource> resp = controller.serveMedia(req("/api/media/billboards/1/video.mp4"), "bytes=100-");
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE);
        assertThat(resp.getHeaders().getFirst(HttpHeaders.CONTENT_RANGE)).isEqualTo("bytes */26");
    }
}
