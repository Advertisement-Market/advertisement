package com.theadbasket.backend.advertiser;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.theadbasket.backend.common.storage.FileStorageService;
import com.theadbasket.backend.common.storage.ObjectStore;
import com.theadbasket.backend.config.DateTimeConfig;

/**
 * Periodically sweeps orphaned advertiser profile ({@code advertisers/{id}},
 * {@code private/advertisers/{id}}) and campaign brief ({@code campaigns/{id}},
 * {@code private/campaigns/{id}}) storage directories whose parent DB row no longer exists.
 *
 * <p>Uses the same safety controls as the owner orphan cleanup job: dry-run by default,
 * canonical positive IDs only, grace period against in-flight uploads, batched DB existence
 * checks (500 IDs), circuit breaker on orphan counts/percent, and zero {@code java.nio.file.*} usage.
 */
@Component
@ConditionalOnProperty(name = "app.media.orphan-cleanup-enabled", havingValue = "true", matchIfMissing = true)
public class AdvertiserOrphanedMediaCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(AdvertiserOrphanedMediaCleanupJob.class);

    static final String ADVERTISERS_ROOT = "advertisers";
    static final String PRIVATE_ADVERTISERS_ROOT = "private/advertisers";
    static final String CAMPAIGNS_ROOT = "campaigns";
    static final String PRIVATE_CAMPAIGNS_ROOT = "private/campaigns";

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

    private final AdvertiserProfileRepository profileRepository;
    private final CampaignBriefRepository briefRepository;
    private final FileStorageService fileStorageService;
    private final ObjectStore objectStore;
    private final Clock clock;
    private final Duration gracePeriod;
    private final boolean dryRun;
    private final int maxDeleteCount;
    private final int maxDeletePercent;

    @Autowired
    public AdvertiserOrphanedMediaCleanupJob(
            AdvertiserProfileRepository profileRepository,
            CampaignBriefRepository briefRepository,
            FileStorageService fileStorageService,
            ObjectStore objectStore,
            @Autowired(required = false) Clock clock,
            @Value("${app.media.orphan-cleanup-grace-period-minutes:5}") long gracePeriodMinutes,
            @Value("${app.media.orphan-cleanup-dry-run:true}") boolean dryRun,
            @Value("${app.media.orphan-cleanup-max-delete-count:100}") int maxDeleteCount,
            @Value("${app.media.orphan-cleanup-max-delete-percent:25}") int maxDeletePercent) {
        this(
                profileRepository,
                briefRepository,
                fileStorageService,
                objectStore,
                clock,
                Duration.ofMinutes(Math.max(0, gracePeriodMinutes)),
                dryRun,
                maxDeleteCount,
                maxDeletePercent
        );
    }

    AdvertiserOrphanedMediaCleanupJob(
            AdvertiserProfileRepository profileRepository,
            CampaignBriefRepository briefRepository,
            FileStorageService fileStorageService,
            ObjectStore objectStore,
            Clock clock,
            Duration gracePeriod,
            boolean dryRun,
            int maxDeleteCount,
            int maxDeletePercent) {
        this.profileRepository = profileRepository;
        this.briefRepository = briefRepository;
        this.fileStorageService = fileStorageService;
        this.objectStore = objectStore;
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
            log.error("Advertiser orphaned media cleanup sweep failed unexpectedly: {}", e.getMessage(), e);
        }
    }

    public SweepResult sweepOrphanedDirectories() {
        RootScan advPub = scanRoot(ADVERTISERS_ROOT);
        RootScan advPriv = scanRoot(PRIVATE_ADVERTISERS_ROOT);
        RootScan cmpPub = scanRoot(CAMPAIGNS_ROOT);
        RootScan cmpPriv = scanRoot(PRIVATE_CAMPAIGNS_ROOT);

        int totalScanned = advPub.scanned() + advPriv.scanned() + cmpPub.scanned() + cmpPriv.scanned();
        int totalSkippedGrace = advPub.skippedGrace() + advPriv.skippedGrace() + cmpPub.skippedGrace() + cmpPriv.skippedGrace();
        int totalSkippedInvalid = advPub.skippedInvalid() + advPriv.skippedInvalid() + cmpPub.skippedInvalid() + cmpPriv.skippedInvalid();
        int checkedCandidates = advPub.candidates().size() + advPriv.candidates().size()
                + cmpPub.candidates().size() + cmpPriv.candidates().size();

        Set<Long> profileCandidateIds = new HashSet<>();
        profileCandidateIds.addAll(advPub.candidates().keySet());
        profileCandidateIds.addAll(advPriv.candidates().keySet());

        Set<Long> briefCandidateIds = new HashSet<>();
        briefCandidateIds.addAll(cmpPub.candidates().keySet());
        briefCandidateIds.addAll(cmpPriv.candidates().keySet());

        if (profileCandidateIds.isEmpty() && briefCandidateIds.isEmpty()) {
            return new SweepResult(totalScanned, 0, totalSkippedGrace, totalSkippedInvalid, 0, 0, 0, false, dryRun);
        }

        Set<Long> existingProfiles = findExistingIdsInBatches(profileCandidateIds, profileRepository::findExistingIds);
        Set<Long> existingBriefs = findExistingIdsInBatches(briefCandidateIds, briefRepository::findExistingIds);

        List<String> orphans = new ArrayList<>();
        collectOrphans(advPub.candidates(), existingProfiles, orphans);
        collectOrphans(advPriv.candidates(), existingProfiles, orphans);
        collectOrphans(cmpPub.candidates(), existingBriefs, orphans);
        collectOrphans(cmpPriv.candidates(), existingBriefs, orphans);

        if (isCircuitBreakerTripped(orphans.size(), checkedCandidates)) {
            log.error(
                    "Advertiser orphaned media cleanup ABORTED by circuit breaker: orphans={} checkedCandidates={} (maxCount={}, maxPercent={}%)",
                    orphans.size(), checkedCandidates, maxDeleteCount, maxDeletePercent);
            return new SweepResult(totalScanned, checkedCandidates, totalSkippedGrace, totalSkippedInvalid,
                    orphans.size(), 0, 0, true, dryRun);
        }

        int removed = 0;
        int failed = 0;
        int dryRunLogged = 0;
        for (String relativeDir : orphans) {
            if (dryRun) {
                if (dryRunLogged < MAX_DRY_RUN_LOG_ENTRIES) {
                    log.info("[DRY-RUN] Would remove orphaned advertiser/campaign directory '{}'", relativeDir);
                    dryRunLogged++;
                }
                continue;
            }
            try {
                fileStorageService.deleteDirectory(relativeDir);
                removed++;
                log.info("Swept orphaned directory '{}'", relativeDir);
            } catch (Exception e) {
                failed++;
                log.error("Failed to sweep orphaned directory '{}': {}", relativeDir, e.getMessage(), e);
            }
        }

        SweepResult result = new SweepResult(totalScanned, checkedCandidates, totalSkippedGrace, totalSkippedInvalid,
                orphans.size(), removed, failed, false, dryRun);
        log.info(
                "Advertiser orphaned media sweep summary: dryRun={} aborted={} scanned={} checkedCandidates={} skippedGrace={} skippedInvalid={} orphaned={} removed={} failed={}",
                result.dryRun(), result.abortedByCircuitBreaker(), result.scanned(), result.checkedCandidates(),
                result.skippedGrace(), result.skippedInvalid(), result.orphaned(), result.removed(), result.failed());
        return result;
    }

    private RootScan scanRoot(String root) {
        String prefix = root + "/";
        List<ObjectStore.StoredObjectSummary> summaries = objectStore.list(root);
        if (summaries.isEmpty()) {
            return new RootScan(0, 0, 0, Map.of());
        }

        Instant cutoff = clock.instant().minus(gracePeriod);
        Map<String, Instant> newestBySegment = new HashMap<>();
        for (ObjectStore.StoredObjectSummary summary : summaries) {
            String key = summary.key();
            if (key == null || !key.startsWith(prefix)) {
                continue;
            }
            String rest = key.substring(prefix.length());
            int slash = rest.indexOf('/');
            String segment = slash >= 0 ? rest.substring(0, slash) : rest;
            if (segment.isBlank()) {
                continue;
            }
            Instant mtime = summary.lastModified();
            newestBySegment.merge(segment, mtime, (a, b) -> b.isAfter(a) ? b : a);
        }

        int scanned = 0;
        int skippedGrace = 0;
        int skippedInvalid = 0;
        Map<Long, String> candidates = new HashMap<>();

        for (Map.Entry<String, Instant> entry : newestBySegment.entrySet()) {
            Long id = parsePositiveId(entry.getKey());
            if (id == null) {
                skippedInvalid++;
                continue;
            }
            scanned++;
            if (entry.getValue().isAfter(cutoff)) {
                skippedGrace++;
                continue;
            }
            candidates.put(id, prefix + id);
        }
        return new RootScan(scanned, skippedGrace, skippedInvalid, candidates);
    }

    private static Set<Long> findExistingIdsInBatches(
            Set<Long> allIds, Function<Collection<Long>, Set<Long>> finder) {
        if (allIds.isEmpty()) {
            return Set.of();
        }
        List<Long> idList = new ArrayList<>(allIds);
        Set<Long> existing = new HashSet<>();
        for (int i = 0; i < idList.size(); i += DB_QUERY_BATCH_SIZE) {
            List<Long> chunk = idList.subList(i, Math.min(i + DB_QUERY_BATCH_SIZE, idList.size()));
            Set<Long> found = finder.apply(chunk);
            if (found != null) {
                existing.addAll(found);
            }
        }
        return existing;
    }

    private static void collectOrphans(
            Map<Long, String> candidates, Set<Long> existingIds, List<String> out) {
        for (Map.Entry<Long, String> entry : candidates.entrySet()) {
            if (!existingIds.contains(entry.getKey())) {
                out.add(entry.getValue());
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

    static Long parsePositiveId(String name) {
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
