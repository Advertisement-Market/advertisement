package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;

import com.theadbasket.backend.notification.NotificationCategory;
import com.theadbasket.backend.notification.NotificationService;
import com.theadbasket.backend.notification.NotificationTone;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

class CampaignNotificationListenerTest {

    @Test
    void createsAppropriateNotificationPerStatusAndTruncatesLongTitle() {
        NotificationService notificationService = mock(NotificationService.class);
        UserRepository userRepository = mock(UserRepository.class);
        User user = new User("A", "B", "a@b.local", "h", "9000000000", Role.ADVERTISER);
        when(userRepository.getReferenceById(7L)).thenReturn(user);

        CampaignNotificationListener listener = new CampaignNotificationListener(notificationService, userRepository);
        listener.onCampaignStatusChanged(new CampaignStatusChangedEvent(
                7L, 12L, "Diwali Blitz", null, CampaignStatus.PENDING_REVIEW));

        verify(notificationService).createNotification(
                eq(user),
                eq("Campaign Submitted for Review"),
                eq("Your campaign \"Diwali Blitz\" has been submitted for review."),
                eq(NotificationCategory.SYSTEM),
                eq(NotificationTone.INDIGO),
                eq("/advertisers/dashboard?tab=campaigns")
        );

        String longMsg = CampaignNotificationListener.messageFor("X".repeat(600), CampaignStatus.ACTIVE);
        assertThat(longMsg.length()).isLessThanOrEqualTo(500);
        assertThat(longMsg).endsWith("...\" is now live.");
    }

    @Test
    void swallowsNotificationServiceExceptions() {
        NotificationService notificationService = mock(NotificationService.class);
        UserRepository userRepository = mock(UserRepository.class);
        when(userRepository.getReferenceById(7L))
                .thenReturn(new User("A", "B", "a@b.local", "h", "9000000000", Role.ADVERTISER));
        when(notificationService.createNotification(any(), anyString(), anyString(), any(), any(), anyString()))
                .thenThrow(new RuntimeException("boom"));

        CampaignNotificationListener listener = new CampaignNotificationListener(notificationService, userRepository);
        listener.onCampaignStatusChanged(new CampaignStatusChangedEvent(
                7L, 12L, "Test", CampaignStatus.PENDING_REVIEW, CampaignStatus.ACTIVE));
    }
}
