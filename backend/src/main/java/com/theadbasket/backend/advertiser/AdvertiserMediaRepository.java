package com.theadbasket.backend.advertiser;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AdvertiserMediaRepository extends JpaRepository<AdvertiserMedia, Long> {

    List<AdvertiserMedia> findByProfileIdOrderByCreatedAtAsc(Long profileId);

    Optional<AdvertiserMedia> findByProfileIdAndCategory(Long profileId, AdvertiserMediaCategory category);

    Optional<AdvertiserMedia> findByIdAndProfileId(Long id, Long profileId);

    Optional<AdvertiserMedia> findByProfileIdAndUploadId(Long profileId, String uploadId);
}
