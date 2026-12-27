package com.theadbasket.backend.advertiser;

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
 * Persists advertiser notifications for campaign brief submissions and lifecycle changes.
 * Runs {@code AFTER_COMMIT} in {@code REQUIRES_NEW} and swallows errors so notification
 * failures never fail or roll back campaign operations.
 */
@Component
public class CampaignNotificationListener {

    private static final Logger log = LoggerFactory.getLogger(CampaignNotificationListener.class);
    static final int MAX_MESSAGE_LENGTH = 500;
    static final String TARGET_URL = "/advertisers/dashboard?tab=campaigns";

    private final NotificationService notificationService;
    private final UserRepository userRepository;

    public CampaignNotificationListener(
            NotificationService notificationService,
            UserRepository userRepository) {
        this.notificationService = notificationService;
        this.userRepository = userRepository;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onCampaignStatusChanged(CampaignStatusChangedEvent event) {
        if (event == null || event.userId() == null || event.newStatus() == null) {
            return;
        }
        try {
            User user = userRepository.getReferenceById(event.userId());
            String title = titleFor(event.newStatus());
            String message = messageFor(event.title(), event.newStatus());
            NotificationTone tone = toneFor(event.newStatus());

            Notification created = notificationService.createNotification(
                    user,
                    title,
                    message,
                    NotificationCategory.SYSTEM,
                    tone,
                    TARGET_URL
            );
            log.info("Created campaign notification id={} campaignId={} status={} userId={}",
                    created != null ? created.getId() : null,
                    event.campaignId(),
                    event.newStatus(),
                    event.userId());
        } catch (Exception ex) {
            log.error("Failed to create campaign notification campaignId={} status={} userId={}: {}",
                    event.campaignId(), event.newStatus(), event.userId(), ex.getMessage());
        }
    }

    private static String titleFor(CampaignStatus status) {
        return switch (status) {
            case PENDING_REVIEW -> "Campaign Submitted for Review";
            case ACTIVE -> "Campaign is Now Live";
            case SCHEDULED -> "Campaign Approved & Scheduled";
            case COMPLETED -> "Campaign Completed";
            case CANCELLED -> "Campaign Cancelled";
            case DRAFT -> "Campaign Moved to Draft";
        };
    }

    private static NotificationTone toneFor(CampaignStatus status) {
        return switch (status) {
            case PENDING_REVIEW -> NotificationTone.INDIGO;
            case ACTIVE, COMPLETED -> NotificationTone.GREEN;
            case SCHEDULED -> NotificationTone.TEAL;
            case CANCELLED -> NotificationTone.ROSE;
            case DRAFT -> NotificationTone.GOLD;
        };
    }

    static String messageFor(String rawTitle, CampaignStatus status) {
        String safeTitle = (rawTitle == null || rawTitle.isBlank()) ? "Untitled campaign" : rawTitle.trim();
        String suffix = switch (status) {
            case PENDING_REVIEW -> "\" has been submitted for review.";
            case ACTIVE -> "\" is now live.";
            case SCHEDULED -> "\" has been approved and scheduled.";
            case COMPLETED -> "\" has been marked completed.";
            case CANCELLED -> "\" has been cancelled.";
            case DRAFT -> "\" has been moved back to draft.";
        };
        String prefix = "Your campaign \"";
        int maxTitleLen = MAX_MESSAGE_LENGTH - prefix.length() - suffix.length();
        if (safeTitle.length() > maxTitleLen) {
            safeTitle = safeTitle.substring(0, Math.max(0, maxTitleLen - 3)) + "...";
        }
        return prefix + safeTitle + suffix;
    }
}
