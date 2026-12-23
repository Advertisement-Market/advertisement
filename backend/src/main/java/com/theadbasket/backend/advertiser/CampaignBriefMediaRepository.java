package com.theadbasket.backend.advertiser;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface CampaignBriefMediaRepository extends JpaRepository<CampaignBriefMedia, Long> {

    List<CampaignBriefMedia> findByBriefIdOrderByCreatedAtAsc(Long briefId);

    Optional<CampaignBriefMedia> findByIdAndBriefId(Long id, Long briefId);

    Optional<CampaignBriefMedia> findByBriefIdAndUploadId(Long briefId, String uploadId);

    long countByBriefIdAndCategory(Long briefId, CampaignMediaCategory category);
}
