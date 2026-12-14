package com.theadbasket.backend.advertiser;

import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdvertiserProfileRepository extends JpaRepository<AdvertiserProfile, Long> {

    @EntityGraph(attributePaths = {"user", "address", "industries"})
    Optional<AdvertiserProfile> findByUserId(Long userId);

    boolean existsByGstNumber(String gstNumber);

    boolean existsByGstNumberAndUserIdNot(String gstNumber, Long userId);
}
