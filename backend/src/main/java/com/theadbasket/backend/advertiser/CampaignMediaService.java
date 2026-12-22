package com.theadbasket.backend.advertiser;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import com.theadbasket.backend.advertiser.dto.CampaignMediaResponse;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.common.storage.FileStorageService;
import com.theadbasket.backend.common.storage.ObjectStore;

/**
 * Ownership-scoped media attachment pipeline for advertiser {@link CampaignBrief}s.
 *
 * <p>Routes uploads to {@link FileStorageService#storeImage}, {@link FileStorageService#storeVideo},
 * or {@link FileStorageService#storeDocument} based on {@link CampaignMediaCategory}.
 * Zero {@code java.nio.file.*} usage.
 */
@Service
public class CampaignMediaService {

    private static final Logger log = LoggerFactory.getLogger(CampaignMediaService.class);

    private final CampaignBriefRepository briefRepository;
    private final CampaignBriefMediaRepository mediaRepository;
    private final FileStorageService fileStorageService;

    public CampaignMediaService(
            CampaignBriefRepository briefRepository,
            CampaignBriefMediaRepository mediaRepository,
            FileStorageService fileStorageService) {
        this.briefRepository = briefRepository;
        this.mediaRepository = mediaRepository;
        this.fileStorageService = fileStorageService;
    }

    @Transactional(readOnly = true)
    public List<CampaignMediaResponse> listMedia(Long userId, Long campaignId) {
        CampaignBrief brief = loadOwnedBrief(userId, campaignId);
        return mediaRepository.findByBriefIdOrderByCreatedAtAsc(brief.getId()).stream()
                .map(CampaignMediaResponse::from)
                .toList();
    }

    @Transactional
    public CampaignMediaResponse uploadMedia(
            Long userId,
            Long campaignId,
            CampaignMediaCategory category,
            MultipartFile file,
            String clientUploadId) {
        if (category == null) {
            throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
        }
        if (file == null || file.isEmpty()) {
            throw new BadRequestException(ErrorCode.INVALID_FILE, "File is required.");
        }

        CampaignBrief brief = loadOwnedBrief(userId, campaignId);
        String uploadId = (clientUploadId != null && !clientUploadId.isBlank())
                ? clientUploadId.trim()
                : UUID.randomUUID().toString();
        if (uploadId.length() > 64) {
            uploadId = uploadId.substring(0, 64);
        }

        Optional<CampaignBriefMedia> existing =
                mediaRepository.findByBriefIdAndUploadId(brief.getId(), uploadId);
        if (existing.isPresent()) {
            log.debug("Returning idempotent campaign media id={} for brief id={}",
                    existing.get().getId(), brief.getId());
            return CampaignMediaResponse.from(existing.get());
        }

        String subDir = category.isPrivate()
                ? "private/campaigns/" + brief.getId()
                : "campaigns/" + brief.getId();

        FileStorageService.StoredFile stored = switch (category.storageKind()) {
            case IMAGE -> fileStorageService.storeImage(subDir, file, file.getOriginalFilename());
            case VIDEO -> fileStorageService.storeVideo(subDir, file, file.getOriginalFilename());
            case DOCUMENT -> fileStorageService.storeDocument(subDir, file, file.getOriginalFilename());
        };

        registerRollbackDelete(stored.storageKey());

        CampaignBriefMedia media = new CampaignBriefMedia();
        media.setBrief(brief);
        media.setCategory(category);
        media.setStorageKey(stored.storageKey());
        media.setUploadId(uploadId);
        media.setOriginalName(stored.originalName());
        media.setContentType(stored.contentType());
        media.setFileSizeBytes(stored.fileSizeBytes());
        media.setPrivate(category.isPrivate());

        CampaignBriefMedia saved = mediaRepository.saveAndFlush(media);
        log.info("Stored campaign media id={} category={} brief id={}",
                saved.getId(), category, brief.getId());
        return CampaignMediaResponse.from(saved);
    }

    @Transactional
    public void deleteMedia(Long userId, Long campaignId, Long mediaId) {
        CampaignBrief brief = loadOwnedBrief(userId, campaignId);
        CampaignBriefMedia media = mediaRepository.findByIdAndBriefId(mediaId, brief.getId())
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.MEDIA_NOT_FOUND));
        String key = media.getStorageKey();
        mediaRepository.delete(media);
        registerAfterCommitDelete(key);
        log.info("Deleted campaign media id={} from brief id={}", mediaId, brief.getId());
    }

    @Transactional(readOnly = true)
    public RawCampaignMediaResource openPrivateMedia(Long userId, Long campaignId, Long mediaId) {
        CampaignBrief brief = loadOwnedBrief(userId, campaignId);
        CampaignBriefMedia media = mediaRepository.findByIdAndBriefId(mediaId, brief.getId())
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.MEDIA_NOT_FOUND));
        ObjectStore.StoredObject stored = fileStorageService.open(media.getStorageKey())
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.MEDIA_NOT_FOUND));
        return new RawCampaignMediaResource(media, stored);
    }

    @Transactional
    public void deleteAllMediaForBrief(Long briefId) {
        List<CampaignBriefMedia> all = mediaRepository.findByBriefIdOrderByCreatedAtAsc(briefId);
        if (all.isEmpty()) {
            return;
        }
        List<String> keys = all.stream().map(CampaignBriefMedia::getStorageKey).toList();
        mediaRepository.deleteAll(all);
        for (String key : keys) {
            registerAfterCommitDelete(key);
        }
    }

    private CampaignBrief loadOwnedBrief(Long userId, Long campaignId) {
        return briefRepository.findByIdAndUserId(campaignId, userId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.CAMPAIGN_NOT_FOUND));
    }

    private void registerAfterCommitDelete(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return;
        }
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    fileStorageService.deleteQuietly(storageKey);
                }
            });
        } else {
            fileStorageService.deleteQuietly(storageKey);
        }
    }

    private void registerRollbackDelete(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return;
        }
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) {
                        fileStorageService.deleteQuietly(storageKey);
                    }
                }
            });
        }
    }

    public record RawCampaignMediaResource(CampaignBriefMedia media, ObjectStore.StoredObject stored) {
    }
}
