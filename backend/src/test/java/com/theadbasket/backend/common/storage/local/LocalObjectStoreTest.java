package com.theadbasket.backend.common.storage.local;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.storage.ObjectStore;

class LocalObjectStoreTest {

    @TempDir
    Path tempDir;

    private LocalObjectStore store;

    @BeforeEach
    void setUp() {
        store = new LocalObjectStore(tempDir.toString());
    }

    @Test
    @DisplayName("put, get, list, delete, and deletePrefix round-trip cleanly")
    void crudRoundTrip() throws IOException {
        byte[] payload = "hello object store".getBytes(StandardCharsets.UTF_8);
        long written = store.put(
                "billboards/42/photo.jpg",
                new ByteArrayInputStream(payload),
                payload.length,
                "image/jpeg");
        assertThat(written).isEqualTo(payload.length);

        Optional<ObjectStore.StoredObject> opened = store.get("billboards/42/photo.jpg");
        assertThat(opened).isPresent();
        try (var in = opened.get().stream()) {
            assertThat(in.readAllBytes()).isEqualTo(payload);
        }
        assertThat(opened.get().contentLength()).isEqualTo(payload.length);

        List<ObjectStore.StoredObjectSummary> listed = store.list("billboards");
        assertThat(listed).hasSize(1);
        assertThat(listed.getFirst().key()).isEqualTo("billboards/42/photo.jpg");
        assertThat(listed.getFirst().lastModified()).isNotNull();

        store.deletePrefix("billboards/42");
        assertThat(store.get("billboards/42/photo.jpg")).isEmpty();
        assertThat(store.list("billboards")).isEmpty();
    }

    @Test
    @DisplayName("list returns empty for nonexistent prefix")
    void list_missingPrefix_returnsEmpty() {
        assertThat(store.list("does-not-exist")).isEmpty();
    }

    @Test
    @DisplayName("rejects path traversal and absolute keys")
    void resolveSafe_rejectsTraversal() {
        assertThatThrownBy(() -> store.get("../secret.txt")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> store.get("/etc/passwd")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> store.put("  ", new ByteArrayInputStream(new byte[0]), 0, "text/plain"))
                .isInstanceOf(BadRequestException.class);
    }
}
