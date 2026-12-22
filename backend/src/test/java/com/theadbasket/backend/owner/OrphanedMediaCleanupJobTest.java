package com.theadbasket.backend.owner;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.theadbasket.backend.common.storage.FileStorageService;
import com.theadbasket.backend.common.storage.ObjectStore;
import com.theadbasket.backend.common.storage.local.LocalObjectStore;

class OrphanedMediaCleanupJobTest {

    @TempDir
    Path tempRoot;

    private BillboardListingRepository listingRepository;
    private FileStorageService fileStorageService;
    private ObjectStore objectStore;
    private Instant now;

    @BeforeEach
    void setUp() {
        listingRepository = mock(BillboardListingRepository.class);
        fileStorageService = mock(FileStorageService.class);
        objectStore = new LocalObjectStore(tempRoot.toString());
        now = Instant.parse("2026-12-02T12:00:00Z");
    }

    private OrphanedMediaCleanupJob newJob(boolean dryRun, int maxCount, int maxPercent) {
        return new OrphanedMediaCleanupJob(
                listingRepository,
                fileStorageService,
                objectStore,
                Clock.fixed(now, ZoneOffset.UTC),
                Duration.ofMinutes(5),
                dryRun,
                maxCount,
                maxPercent
        );
    }

    @Test
    @DisplayName("sweeps stale orphaned documents/{id} and billboards/{id} while preserving live, grace-period, and invalid entries")
    void sweepOrphanedDirectories_cleansOnlyStaleOrphans() throws IOException {
        Path docsRoot = Files.createDirectories(tempRoot.resolve("documents"));
        Path bbRoot = Files.createDirectories(tempRoot.resolve("billboards"));

        Instant staleTime = now.minus(Duration.ofMinutes(10));
        Instant exactBoundary = now.minus(Duration.ofMinutes(5));
        Instant freshTime = now.minus(Duration.ofMinutes(1));

        // 101: live listing (preserved)
        Path doc101 = Files.createDirectories(docsRoot.resolve("101"));
        Path bb101 = Files.createDirectories(bbRoot.resolve("101"));
        Files.setLastModifiedTime(doc101, FileTime.from(staleTime));
        Files.setLastModifiedTime(bb101, FileTime.from(staleTime));

        // 102: orphaned in both roots, older than grace period (deleted)
        Path doc102 = Files.createDirectories(docsRoot.resolve("102"));
        Path bb102 = Files.createDirectories(bbRoot.resolve("102"));
        Files.setLastModifiedTime(doc102, FileTime.from(staleTime));
        Files.setLastModifiedTime(bb102, FileTime.from(staleTime));

        // 103: orphaned, within grace period (preserved)
        Path doc103 = Files.createDirectories(docsRoot.resolve("103"));
        Files.setLastModifiedTime(doc103, FileTime.from(freshTime));

        // 104: orphaned, at exact 5m grace boundary (not strictly after cutoff -> swept)
        Path doc104 = Files.createDirectories(docsRoot.resolve("104"));
        Files.setLastModifiedTime(doc104, FileTime.from(exactBoundary));

        // Leading zeros, overflow, non-numeric, loose files (ignored)
        Files.createDirectories(docsRoot.resolve("007"));
        Files.createDirectories(docsRoot.resolve("999999999999999999999999"));
        Files.createDirectories(docsRoot.resolve("tmp_backup"));
        Files.writeString(docsRoot.resolve("readme.txt"), "ignore");

        when(listingRepository.findExistingIds(anyCollection())).thenReturn(Set.of(101L));

        OrphanedMediaCleanupJob.SweepResult result = newJob(false, 100, 100).sweepOrphanedDirectories();

        assertThat(result.orphaned()).isEqualTo(3);
        assertThat(result.removed()).isEqualTo(3);
        assertThat(result.abortedByCircuitBreaker()).isFalse();
        verify(fileStorageService).deleteDirectory("documents/102");
        verify(fileStorageService).deleteDirectory("billboards/102");
        verify(fileStorageService).deleteDirectory("documents/104");
        verify(fileStorageService, never()).deleteDirectory("documents/101");
        verify(fileStorageService, never()).deleteDirectory("billboards/101");
        verify(fileStorageService, never()).deleteDirectory("documents/103");
        verify(fileStorageService, never()).deleteDirectory("documents/007");
    }

    @Test
    @DisplayName("dry-run mode reports orphans without calling deleteDirectory")
    void sweepOrphanedDirectories_dryRunDoesNotDelete() throws IOException {
        Path docsRoot = Files.createDirectories(tempRoot.resolve("documents"));
        Path doc102 = Files.createDirectories(docsRoot.resolve("102"));
        Files.setLastModifiedTime(doc102, FileTime.from(now.minus(Duration.ofMinutes(10))));
        when(listingRepository.findExistingIds(anyCollection())).thenReturn(Set.of());

        OrphanedMediaCleanupJob.SweepResult result = newJob(true, 100, 100).sweepOrphanedDirectories();

        assertThat(result.dryRun()).isTrue();
        assertThat(result.orphaned()).isEqualTo(1);
        assertThat(result.removed()).isZero();
        verify(fileStorageService, never()).deleteDirectory(any());
    }

    @Test
    @DisplayName("circuit breaker aborts sweep when orphan count exceeds threshold")
    void sweepOrphanedDirectories_tripsCircuitBreaker() throws IOException {
        Path docsRoot = Files.createDirectories(tempRoot.resolve("documents"));
        Instant stale = now.minus(Duration.ofMinutes(10));
        for (long id = 1; id <= 3; id++) {
            Path dir = Files.createDirectories(docsRoot.resolve(String.valueOf(id)));
            Files.setLastModifiedTime(dir, FileTime.from(stale));
        }
        when(listingRepository.findExistingIds(anyCollection())).thenReturn(Set.of());

        OrphanedMediaCleanupJob.SweepResult result = newJob(false, 2, 100).sweepOrphanedDirectories();

        assertThat(result.abortedByCircuitBreaker()).isTrue();
        assertThat(result.orphaned()).isEqualTo(3);
        assertThat(result.removed()).isZero();
        verify(fileStorageService, never()).deleteDirectory(any());
    }

    @Test
    @DisplayName("circuit breaker percent uses checkedCandidates rather than totalScanned (grace-skipped dirs do not dilute ratio)")
    void sweepOrphanedDirectories_breakerDenominatorExcludesGraceSkipped() throws IOException {
        Path docsRoot = Files.createDirectories(tempRoot.resolve("documents"));
        Instant stale = now.minus(Duration.ofMinutes(10));
        Instant fresh = now.minus(Duration.ofMinutes(1));

        // 35 fresh dirs skipped by grace + 10 stale orphan dirs -> totalScanned=45, checkedCandidates=10, orphans=10 (100% > 25%)
        for (long id = 1; id <= 35; id++) {
            Path dir = Files.createDirectories(docsRoot.resolve(String.valueOf(id)));
            Files.setLastModifiedTime(dir, FileTime.from(fresh));
        }
        for (long id = 101; id <= 110; id++) {
            Path dir = Files.createDirectories(docsRoot.resolve(String.valueOf(id)));
            Files.setLastModifiedTime(dir, FileTime.from(stale));
        }
        when(listingRepository.findExistingIds(anyCollection())).thenReturn(Set.of());

        OrphanedMediaCleanupJob.SweepResult result = newJob(false, 100, 25).sweepOrphanedDirectories();

        assertThat(result.scanned()).isEqualTo(45);
        assertThat(result.skippedGrace()).isEqualTo(35);
        assertThat(result.checkedCandidates()).isEqualTo(10);
        assertThat(result.orphaned()).isEqualTo(10);
        assertThat(result.abortedByCircuitBreaker()).isTrue();
        assertThat(result.removed()).isZero();
        verify(fileStorageService, never()).deleteDirectory(any());
    }

    @Test
    @DisplayName("continues deleting remaining orphans if one deleteDirectory call throws")
    void sweepOrphanedDirectories_isolatesDeleteFailures() throws IOException {
        Path docsRoot = Files.createDirectories(tempRoot.resolve("documents"));
        Instant stale = now.minus(Duration.ofMinutes(10));
        Files.setLastModifiedTime(Files.createDirectories(docsRoot.resolve("201")), FileTime.from(stale));
        Files.setLastModifiedTime(Files.createDirectories(docsRoot.resolve("202")), FileTime.from(stale));
        when(listingRepository.findExistingIds(anyCollection())).thenReturn(Set.of());
        doThrow(new RuntimeException("I/O error")).when(fileStorageService).deleteDirectory("documents/201");

        OrphanedMediaCleanupJob.SweepResult result = newJob(false, 100, 100).sweepOrphanedDirectories();

        assertThat(result.orphaned()).isEqualTo(2);
        assertThat(result.removed()).isEqualTo(1);
        assertThat(result.failed()).isEqualTo(1);
        verify(fileStorageService).deleteDirectory("documents/202");
    }

    @Test
    @DisplayName("chunks findExistingIds queries into batches of 500")
    void sweepOrphanedDirectories_chunksLargeIdSets() throws IOException {
        Path docsRoot = Files.createDirectories(tempRoot.resolve("documents"));
        Instant stale = now.minus(Duration.ofMinutes(10));
        for (long id = 1; id <= 501; id++) {
            Path dir = Files.createDirectories(docsRoot.resolve(String.valueOf(id)));
            Files.setLastModifiedTime(dir, FileTime.from(stale));
        }
        when(listingRepository.findExistingIds(anyCollection())).thenReturn(Set.of());

        OrphanedMediaCleanupJob.SweepResult result = newJob(true, 1000, 100).sweepOrphanedDirectories();

        assertThat(result.orphaned()).isEqualTo(501);
        verify(listingRepository, times(2)).findExistingIds(anyCollection());
    }

    @Test
    @DisplayName("skips symlinked directories without following or deleting them")
    void sweepOrphanedDirectories_skipsSymlinks() throws IOException {
        Path docsRoot = Files.createDirectories(tempRoot.resolve("documents"));
        Path externalTarget = Files.createDirectories(tempRoot.resolve("outside"));
        Path symlink = docsRoot.resolve("301");
        try {
            Files.createSymbolicLink(symlink, externalTarget);
        } catch (UnsupportedOperationException | IOException | SecurityException e) {
            Assumptions.assumeTrue(false, "Symbolic links not supported in current environment: " + e.getMessage());
        }

        OrphanedMediaCleanupJob.SweepResult result = newJob(false, 100, 100).sweepOrphanedDirectories();

        assertThat(result.orphaned()).isZero();
        verify(fileStorageService, never()).deleteDirectory(any());
    }
}
