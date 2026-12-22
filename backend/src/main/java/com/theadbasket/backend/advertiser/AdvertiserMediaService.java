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

import com.theadbasket.backend.advertiser.dto.AdvertiserMediaResponse;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.common.storage.FileStorageService;
import com.theadbasket.backend.common.storage.ObjectStore;

/**
 * Manages advertiser profile media uploads ({@code LOGO} and {@code COMPANY_PROFILE})
 * backed by {@link FileStorageService}.
 *
 * <p>Uses {@code afterCommit} storage cleanup for replaced/deleted files and rollback cleanup
 * if persistence fails after storing a new object. Zero {@code java.nio.file.*} usage.
 */
@Service
public class AdvertiserMediaService {

    private static final Logger log = LoggerFactory.getLogger(AdvertiserMediaService.class);

    private final AdvertiserProfileRepository profileRepository;
    private final AdvertiserMediaRepository mediaRepository;
    private final FileStorageService fileStorageService;

    public AdvertiserMediaService(
            AdvertiserProfileRepository profileRepository,
            AdvertiserMediaRepository mediaRepository,
            FileStorageService fileStorageService) {
        this.profileRepository = profileRepository;
        this.mediaRepository = mediaRepository;
        this.fileStorageService = fileStorageService;
    }

    @Transactional(readOnly = true)
    public List<AdvertiserMediaResponse> listMedia(Long userId) {
        AdvertiserProfile profile = loadProfile(userId);
        return mediaRepository.findByProfileIdOrderByCreatedAtAsc(profile.getId()).stream()
                .map(AdvertiserMediaResponse::from)
                .toList();
    }

    @Transactional
    public AdvertiserMediaResponse uploadMedia(
            Long userId,
            AdvertiserMediaCategory category,
            MultipartFile file,
            String clientUploadId) {
        if (category == null) {
            throw new BadRequestException(ErrorCode.VALIDATION_FAILED);
        }
        if (file == null || file.isEmpty()) {
            throw new BadRequestException(ErrorCode.INVALID_FILE, "File is required.");
        }

        AdvertiserProfile profile = loadProfile(userId);
        Long profileId = profile.getId();
        String uploadId = (clientUploadId != null && !clientUploadId.isBlank())
                ? clientUploadId.trim()
                : UUID.randomUUID().toString();
        if (uploadId.length() > 64) {
            uploadId = uploadId.substring(0, 64);
        }

        Optional<AdvertiserMedia> existingByUploadId =
                mediaRepository.findByProfileIdAndUploadId(profileId, uploadId);
        if (existingByUploadId.isPresent()) {
            log.debug("Returning idempotent advertiser media id={} for profile id={}",
                    existingByUploadId.get().getId(), profileId);
            return AdvertiserMediaResponse.from(existingByUploadId.get());
        }

        String subDir = category.isPrivate()
                ? "private/advertisers/" + profileId
                : "advertisers/" + profileId;

        FileStorageService.StoredFile stored = category == AdvertiserMediaCategory.LOGO
                ? fileStorageService.storeImage(subDir, file, file.getOriginalFilename())
                : fileStorageService.storeDocument(subDir, file, file.getOriginalFilename());

        registerRollbackDelete(stored.storageKey());

        Optional<AdvertiserMedia> previousOpt =
                mediaRepository.findByProfileIdAndCategory(profileId, category);
        String oldKeyToDelete = null;
        AdvertiserMedia entity;
        if (previousOpt.isPresent()) {
            entity = previousOpt.get();
            oldKeyToDelete = entity.getStorageKey();
        } else {
            entity = new AdvertiserMedia();
            entity.setProfile(profile);
            entity.setCategory(category);
        }

        entity.setStorageKey(stored.storageKey());
        entity.setUploadId(uploadId);
        entity.setOriginalName(stored.originalName());
        entity.setContentType(stored.contentType());
        entity.setFileSizeBytes(stored.fileSizeBytes());
        entity.setPrivate(category.isPrivate());

        AdvertiserMedia saved = mediaRepository.saveAndFlush(entity);
        if (oldKeyToDelete != null) {
            registerAfterCommitDelete(oldKeyToDelete);
        }

        log.info("Stored advertiser media id={} category={} profile id={}",
                saved.getId(), category, profileId);
        return AdvertiserMediaResponse.from(saved);
    }

    @Transactional
    public void deleteMedia(Long userId, Long mediaId) {
        AdvertiserProfile profile = loadProfile(userId);
        AdvertiserMedia media = mediaRepository.findByIdAndProfileId(mediaId, profile.getId())
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.MEDIA_NOT_FOUND));

        String storageKey = media.getStorageKey();
        mediaRepository.delete(media);
        registerAfterCommitDelete(storageKey);
        log.info("Deleted advertiser media id={} for profile id={}", mediaId, profile.getId());
    }

    @Transactional(readOnly = true)
    public RawMediaResource openPrivateMedia(Long userId, Long mediaId) {
        AdvertiserProfile profile = loadProfile(userId);
        AdvertiserMedia media = mediaRepository.findByIdAndProfileId(mediaId, profile.getId())
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.MEDIA_NOT_FOUND));

        ObjectStore.StoredObject stored = fileStorageService.open(media.getStorageKey())
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.MEDIA_NOT_FOUND));
        return new RawMediaResource(media, stored);
    }

    /**
     * Reusable cleanup hook for future advertiser profile/account deletion flows.
     * Deletes all DB rows and schedules storage deletion after transaction commit.
     */
    @Transactional
    public void deleteAllMediaForProfile(Long profileId) {
        List<AdvertiserMedia> all = mediaRepository.findByProfileIdOrderByCreatedAtAsc(profileId);
        if (all.isEmpty()) {
            return;
        }
        List<String> keys = all.stream().map(AdvertiserMedia::getStorageKey).toList();
        mediaRepository.deleteAll(all);
        for (String key : keys) {
            registerAfterCommitDelete(key);
        }
        log.info("Scheduled deletion of {} advertiser media assets for profile id={}",
                keys.size(), profileId);
    }

    private AdvertiserProfile loadProfile(Long userId) {
        return profileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.ADVERTISER_PROFILE_NOT_FOUND));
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

    public record RawMediaResource(AdvertiserMedia media, ObjectStore.StoredObject stored) {
    }
}
