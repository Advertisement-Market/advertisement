package com.theadbasket.backend.registration;

/**
 * Domain event published when an advertiser finishes registration.
 * Handled strictly after commit so notification failures never roll back onboarding.
 */
public record AdvertiserRegisteredEvent(Long userId, String briefTitle) {
}
