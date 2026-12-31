package com.theadbasket.backend.registration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.theadbasket.backend.notification.Notification;
import com.theadbasket.backend.notification.NotificationCategory;
import com.theadbasket.backend.notification.NotificationService;
import com.theadbasket.backend.notification.NotificationTone;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

/**
 * Emits the welcome onboarding notification after advertiser registration commits.
 * Runs in {@link Propagation#REQUIRES_NEW} and swallows exceptions so notification failures
 * never break registration or bubble up to the HTTP response.
 */
@Component
public class AdvertiserWelcomeNotificationListener {

    private static final Logger log = LoggerFactory.getLogger(AdvertiserWelcomeNotificationListener.class);
    static final int MAX_MESSAGE_LENGTH = 500;
    static final String TARGET_URL = "/advertisers/dashboard?tab=campaigns";

    private final NotificationService notificationService;
    private final UserRepository userRepository;

    public AdvertiserWelcomeNotificationListener(
            NotificationService notificationService,
            UserRepository userRepository) {
        this.notificationService = notificationService;
        this.userRepository = userRepository;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onAdvertiserRegistered(AdvertiserRegisteredEvent event) {
        try {
            User user = userRepository.getReferenceById(event.userId());
            String message = buildMessage(event.briefTitle());
            Notification created = notificationService.createNotification(
                    user,
                    "Welcome to The AdBasket!",
                    message,
                    NotificationCategory.ONBOARDING,
                    NotificationTone.INDIGO,
                    TARGET_URL
            );
            log.info("Created onboarding welcome notification id={} for advertiser user id={}",
                    created != null ? created.getId() : null, event.userId());
        } catch (Exception ex) {
            log.error("Failed to create onboarding welcome notification for advertiser user id={}: {}",
                    event.userId(), ex.getMessage());
        }
    }

    static String buildMessage(String briefTitle) {
        if (briefTitle == null || briefTitle.isBlank()) {
            return "Your advertiser account is ready. Create a campaign brief or explore verified billboards to get started.";
        }
        String prefix = "Your advertiser account is ready and your campaign brief \"";
        String suffix = "\" has been submitted for review.";
        int maxTitleLen = MAX_MESSAGE_LENGTH - prefix.length() - suffix.length();
        String trimmed = briefTitle.trim();
        if (trimmed.length() > maxTitleLen) {
            trimmed = trimmed.substring(0, Math.max(0, maxTitleLen - 3)) + "...";
        }
        return prefix + trimmed + suffix;
    }
}
