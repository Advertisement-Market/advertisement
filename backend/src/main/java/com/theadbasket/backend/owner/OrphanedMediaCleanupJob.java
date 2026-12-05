package com.theadbasket.backend.owner;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.theadbasket.backend.common.storage.FileStorageService;
import com.theadbasket.backend.config.DateTimeConfig;

/**
 * Periodically sweeps orphaned {@code documents/{id}} and {@code billboards/{id}} storage
 * directories whose parent {@link BillboardListing} row no longer exists in the database
 * (including legacy {@code documents/{id}} directories left behind before PR #78 or after an
 * {@code afterCommit} crash).
 *
 * <p>Safety controls:
 * <ul>
 *   <li>Defaults to {@code dryRun=true} ({@code app.media.orphan-cleanup-dry-run}) for safe rollout.</li>
 *   <li>Never follows symlinks ({@link LinkOption#NOFOLLOW_LINKS}).</li>
 *   <li>Requires canonical positive {@code Long} directory names ({@code String.valueOf(id).equals(name)}).</li>
 *   <li>Checks the newest {@code lastModifiedTime} across the directory and its contents against a
 *       configurable grace period so in-flight uploads are skipped.</li>
 *   <li>Queries {@code billboard_listings} in batches of 500 IDs.</li>
 *   <li>Aborts the entire sweep via a circuit breaker if orphan counts exceed configured thresholds
 *       (measured against DB-checked candidates, never diluted by grace-skipped entries).</li>
 * </ul>
 */
@Component
@ConditionalOnProperty(name = "app.media.orphan-cleanup-enabled", havingValue = "true", matchIfMissing = true)
public class OrphanedMediaCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(OrphanedMediaCleanupJob.class);

    static final int DB_QUERY_BATCH_SIZE = 500;
    private static final int MIN_CANDIDATES_FOR_PERCENT_BREAKER = 10;
    private static final int MAX_DRY_RUN_LOG_ENTRIES = 50;

    public record SweepResult(
            int scanned,
            int checkedCandidates,
            int skippedGrace,
            int skippedInvalid,
            int orphaned,
            int removed,
            int failed,
            boolean abortedByCircuitBreaker,
            boolean dryRun
    ) {
    }

    private record RootScan(
            int scanned,
            int skippedGrace,
            int skippedInvalid,
            Map<Long, String> candidates
    ) {
    }

    private final BillboardListingRepository billboardListingRepository;
    private final FileStorageService fileStorageService;
    private final Clock clock;
    private final Duration gracePeriod;
    private final boolean dryRun;
    private final int maxDeleteCount;
    private final int maxDeletePercent;

    @Autowired
    public OrphanedMediaCleanupJob(
            BillboardListingRepository billboardListingRepository,
            FileStorageService fileStorageService,
            @Autowired(required = false) Clock clock,
            @Value("${app.media.orphan-cleanup-grace-period-minutes:5}") long gracePeriodMinutes,
            @Value("${app.media.orphan-cleanup-dry-run:true}") boolean dryRun,
            @Value("${app.media.orphan-cleanup-max-delete-count:100}") int maxDeleteCount,
            @Value("${app.media.orphan-cleanup-max-delete-percent:25}") int maxDeletePercent) {
        this(
                billboardListingRepository,
                fileStorageService,
                clock,
                Duration.ofMinutes(Math.max(0, gracePeriodMinutes)),
                dryRun,
                maxDeleteCount,
                maxDeletePercent
        );
        log.info(
                "OrphanedMediaCleanupJob initialized: dryRun={} gracePeriodMinutes={} maxDeleteCount={} maxDeletePercent={}%",
                this.dryRun, this.gracePeriod.toMinutes(), this.maxDeleteCount, this.maxDeletePercent
        );
    }

    OrphanedMediaCleanupJob(
            BillboardListingRepository billboardListingRepository,
            FileStorageService fileStorageService,
            Clock clock,
            Duration gracePeriod,
            boolean dryRun,
            int maxDeleteCount,
            int maxDeletePercent) {
        this.billboardListingRepository = billboardListingRepository;
        this.fileStorageService = fileStorageService;
        this.clock = (clock != null) ? clock : Clock.system(DateTimeConfig.IST_ZONE);
        this.gracePeriod = (gracePeriod != null) ? gracePeriod : Duration.ofMinutes(5);
        this.dryRun = dryRun;
        this.maxDeleteCount = maxDeleteCount;
        this.maxDeletePercent = maxDeletePercent;
    }

    @Scheduled(
            initialDelayString = "${app.media.orphan-cleanup-initial-delay-ms:60000}",
            fixedDelayString = "${app.media.orphan-cleanup-interval-ms:3600000}"
    )
    public void scheduledSweep() {
        try {
            sweepOrphanedDirectories();
        } catch (Exception e) {
            log.error("Orphaned media cleanup sweep failed unexpectedly: {}", e.getMessage(), e);
        }
    }

    /**
     * Scans {@code documents/} and {@code billboards/} for stale numeric listing directories whose
     * listing ID is absent from {@code billboard_listings}.
     */
    public SweepResult sweepOrphanedDirectories() {
        RootScan docsScan = scanRoot(StoragePaths.DOCUMENTS_ROOT, StoragePaths.DOCUMENTS_PREFIX);
        RootScan bbScan = scanRoot(StoragePaths.BILLBOARDS_ROOT, StoragePaths.BILLBOARDS_PREFIX);

        int totalScanned = docsScan.scanned() + bbScan.scanned();
        int totalSkippedGrace = docsScan.skippedGrace() + bbScan.skippedGrace();
        int totalSkippedInvalid = docsScan.skippedInvalid() + bbScan.skippedInvalid();
        int checkedCandidates = docsScan.candidates().size() + bbScan.candidates().size();

        Set<Long> allCandidateIds = new HashSet<>();
        allCandidateIds.addAll(docsScan.candidates().keySet());
        allCandidateIds.addAll(bbScan.candidates().keySet());

        if (allCandidateIds.isEmpty()) {
            SweepResult empty = new SweepResult(
                    totalScanned, 0, totalSkippedGrace, totalSkippedInvalid, 0, 0, 0, false, dryRun);
            logSummary(empty);
            return empty;
        }

        Set<Long> existingIds = findExistingIdsInBatches(allCandidateIds);

        List<Map.Entry<Long, String>> orphans = new ArrayList<>();
        collectOrphans(docsScan.candidates(), existingIds, orphans);
        collectOrphans(bbScan.candidates(), existingIds, orphans);

        if (isCircuitBreakerTripped(orphans.size(), checkedCandidates)) {
            log.error(
                    "Orphaned media cleanup ABORTED by circuit breaker: orphans={} checkedCandidates={} (maxCount={}, maxPercent={}%)",
                    orphans.size(), checkedCandidates, maxDeleteCount, maxDeletePercent);
            SweepResult aborted = new SweepResult(
                    totalScanned, checkedCandidates, totalSkippedGrace, totalSkippedInvalid,
                    orphans.size(), 0, 0, true, dryRun);
            logSummary(aborted);
            return aborted;
        }

        int removed = 0;
        int failed = 0;
        int dryRunLogged = 0;
        for (Map.Entry<Long, String> orphan : orphans) {
            Long listingId = orphan.getKey();
            String relativeDir = orphan.getValue();
            if (dryRun) {
                if (dryRunLogged < MAX_DRY_RUN_LOG_ENTRIES) {
                    log.info("[DRY-RUN] Would remove orphaned directory '{}' (missing listing id={})", relativeDir, listingId);
                    dryRunLogged++;
                }
                continue;
            }
            try {
                fileStorageService.deleteDirectory(relativeDir);
                removed++;
                log.info("Swept orphaned directory '{}' (missing listing id={})", relativeDir, listingId);
            } catch (Exception e) {
                failed++;
                log.error("Failed to sweep orphaned directory '{}' for missing listing id={}: {}",
                        relativeDir, listingId, e.getMessage(), e);
            }
        }
        if (dryRun && orphans.size() > MAX_DRY_RUN_LOG_ENTRIES) {
            log.info("[DRY-RUN] ... and {} more orphaned director(y/ies) omitted from log",
                    orphans.size() - MAX_DRY_RUN_LOG_ENTRIES);
        }

        SweepResult result = new SweepResult(
                totalScanned, checkedCandidates, totalSkippedGrace, totalSkippedInvalid,
                orphans.size(), removed, failed, false, dryRun);
        logSummary(result);
        return result;
    }

    private RootScan scanRoot(String rootDirName, String prefix) {
        Path rootPath = fileStorageService.resolvePath(rootDirName);
        if (Files.isSymbolicLink(rootPath) || !Files.isDirectory(rootPath, LinkOption.NOFOLLOW_LINKS)) {
            return new RootScan(0, 0, 0, Map.of());
        }

        Instant cutoff = clock.instant().minus(gracePeriod);
        int scanned = 0;
        int skippedGrace = 0;
        int skippedInvalid = 0;
        Map<Long, String> candidates = new HashMap<>();

        try (var stream = Files.list(rootPath)) {
            for (Path entry : (Iterable<Path>) stream::iterator) {
                if (Files.isSymbolicLink(entry) || !Files.isDirectory(entry, LinkOption.NOFOLLOW_LINKS)) {
                    skippedInvalid++;
                    continue;
                }
                Long listingId = parsePositiveListingId(entry.getFileName().toString());
                if (listingId == null) {
                    skippedInvalid++;
                    continue;
                }
                scanned++;
                try {
                    Instant newestActivity = findNewestModifiedTime(entry);
                    if (newestActivity.isAfter(cutoff)) {
                        skippedGrace++;
                        continue;
                    }
                } catch (IOException e) {
                    log.warn("Could not read lastModifiedTime for {}: {}", entry, e.getMessage());
                    skippedInvalid++;
                    continue;
                }
                candidates.put(listingId, prefix + listingId);
            }
        } catch (IOException e) {
            log.warn("Failed to list storage root '{}': {}", rootDirName, e.getMessage());
        }

        return new RootScan(scanned, skippedGrace, skippedInvalid, candidates);
    }

    private Instant findNewestModifiedTime(Path dir) throws IOException {
        Instant newest = Files.getLastModifiedTime(dir, LinkOption.NOFOLLOW_LINKS).toInstant();
        try (var walk = Files.walk(dir, 2)) {
            for (Path p : (Iterable<Path>) walk::iterator) {
                if (Files.isSymbolicLink(p)) {
                    continue;
                }
                Instant mtime = Files.getLastModifiedTime(p, LinkOption.NOFOLLOW_LINKS).toInstant();
                if (mtime.isAfter(newest)) {
                    newest = mtime;
                }
            }
        }
        return newest;
    }

    private Set<Long> findExistingIdsInBatches(Set<Long> allIds) {
        List<Long> idList = new ArrayList<>(allIds);
        Set<Long> existing = new HashSet<>();
        for (int i = 0; i < idList.size(); i += DB_QUERY_BATCH_SIZE) {
            List<Long> chunk = idList.subList(i, Math.min(i + DB_QUERY_BATCH_SIZE, idList.size()));
            Set<Long> found = billboardListingRepository.findExistingIds(chunk);
            if (found != null) {
                existing.addAll(found);
            }
        }
        return existing;
    }

    private static void collectOrphans(
            Map<Long, String> candidates,
            Set<Long> existingIds,
            List<Map.Entry<Long, String>> out) {
        for (Map.Entry<Long, String> entry : candidates.entrySet()) {
            if (!existingIds.contains(entry.getKey())) {
                out.add(entry);
            }
        }
    }

    private boolean isCircuitBreakerTripped(int orphanCount, int checkedCandidates) {
        if (orphanCount > maxDeleteCount) {
            return true;
        }
        if (checkedCandidates >= MIN_CANDIDATES_FOR_PERCENT_BREAKER && checkedCandidates > 0) {
            double pct = (orphanCount * 100.0) / checkedCandidates;
            return pct > maxDeletePercent;
        }
        return false;
    }

    private void logSummary(SweepResult r) {
        log.info(
                "Orphaned media sweep summary: dryRun={} aborted={} scanned={} checkedCandidates={} skippedGrace={} skippedInvalid={} orphaned={} removed={} failed={}",
                r.dryRun(), r.abortedByCircuitBreaker(), r.scanned(), r.checkedCandidates(), r.skippedGrace(),
                r.skippedInvalid(), r.orphaned(), r.removed(), r.failed()
        );
    }

    static Long parsePositiveListingId(String name) {
        if (name == null || name.isEmpty()) {
            return null;
        }
        try {
            long id = Long.parseLong(name);
            if (id <= 0 || !String.valueOf(id).equals(name)) {
                return null;
            }
            return id;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
