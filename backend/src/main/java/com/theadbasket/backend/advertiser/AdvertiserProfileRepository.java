package com.theadbasket.backend.advertiser;

import java.util.Collection;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AdvertiserProfileRepository extends JpaRepository<AdvertiserProfile, Long> {

    @EntityGraph(attributePaths = {"user", "address", "industries"})
    Optional<AdvertiserProfile> findByUserId(Long userId);

    boolean existsByGstNumber(String gstNumber);

    boolean existsByGstNumberAndUserIdNot(String gstNumber, Long userId);

    @Query("SELECT p.id FROM AdvertiserProfile p WHERE p.id IN :ids")
    Set<Long> findExistingIds(@Param("ids") Collection<Long> ids);
}
