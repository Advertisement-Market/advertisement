package com.theadbasket.backend.owner;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface OwnerNotificationPreferenceRepository
        extends JpaRepository<OwnerNotificationPreference, Long> {

    /** Preferences for the owner whose profile belongs to the given user id. */
    Optional<OwnerNotificationPreference> findByOwnerUserId(Long userId);
}
