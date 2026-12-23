package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.theadbasket.backend.common.storage.FileStorageService;
import com.theadbasket.backend.common.storage.ObjectStore;
import com.theadbasket.backend.common.storage.local.LocalObjectStore;

class AdvertiserOrphanedMediaCleanupJobTest {

    @TempDir
    Path tempRoot;

    private AdvertiserProfileRepository profileRepository;
    private CampaignBriefRepository briefRepository;
    private FileStorageService fileStorageService;
    private ObjectStore objectStore;
    private Instant now;

    @BeforeEach
    void setUp() {
        profileRepository = mock(AdvertiserProfileRepository.class);
        briefRepository = mock(CampaignBriefRepository.class);
        fileStorageService = mock(FileStorageService.class);
        objectStore = new LocalObjectStore(tempRoot.toString());
        now = Instant.parse("2026-12-23T12:00:00Z");
    }

    private AdvertiserOrphanedMediaCleanupJob newJob(boolean dryRun) {
        return new AdvertiserOrphanedMediaCleanupJob(
                profileRepository,
                briefRepository,
                fileStorageService,
                objectStore,
                Clock.fixed(now, ZoneOffset.UTC),
                Duration.ofMinutes(5),
                dryRun,
                100,
                100
        );
    }

    @Test
    void sweepsOnlyStaleOrphanedAdvertiserAndCampaignDirectories() throws IOException {
        Instant stale = now.minus(Duration.ofMinutes(10));
        Instant fresh = now.minus(Duration.ofMinutes(1));

        // Live profile 10 (preserved), orphaned profile 11 (swept), fresh profile 12 (grace-skipped)
        Files.setLastModifiedTime(Files.createDirectories(tempRoot.resolve("advertisers/10")), FileTime.from(stale));
        Files.setLastModifiedTime(Files.createDirectories(tempRoot.resolve("private/advertisers/11")), FileTime.from(stale));
        Files.setLastModifiedTime(Files.createDirectories(tempRoot.resolve("advertisers/12")), FileTime.from(fresh));

        // Live brief 20 (preserved), orphaned brief 21 public & private (swept)
        Files.setLastModifiedTime(Files.createDirectories(tempRoot.resolve("campaigns/20")), FileTime.from(stale));
        Files.setLastModifiedTime(Files.createDirectories(tempRoot.resolve("campaigns/21")), FileTime.from(stale));
        Files.setLastModifiedTime(Files.createDirectories(tempRoot.resolve("private/campaigns/21")), FileTime.from(stale));

        when(profileRepository.findExistingIds(anyCollection())).thenReturn(Set.of(10L));
        when(briefRepository.findExistingIds(anyCollection())).thenReturn(Set.of(20L));

        AdvertiserOrphanedMediaCleanupJob.SweepResult result = newJob(false).sweepOrphanedDirectories();

        assertThat(result.orphaned()).isEqualTo(3);
        assertThat(result.removed()).isEqualTo(3);
        assertThat(result.skippedGrace()).isEqualTo(1);
        verify(fileStorageService).deleteDirectory("private/advertisers/11");
        verify(fileStorageService).deleteDirectory("campaigns/21");
        verify(fileStorageService).deleteDirectory("private/campaigns/21");
        verify(fileStorageService, never()).deleteDirectory("advertisers/10");
        verify(fileStorageService, never()).deleteDirectory("advertisers/12");
        verify(fileStorageService, never()).deleteDirectory("campaigns/20");
    }
}
