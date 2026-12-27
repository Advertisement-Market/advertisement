package com.theadbasket.backend.registration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import com.theadbasket.backend.advertiser.AdvertiserProfileRepository;
import com.theadbasket.backend.advertiser.CampaignBriefRepository;
import com.theadbasket.backend.notification.NotificationCategory;
import com.theadbasket.backend.notification.NotificationRepository;
import com.theadbasket.backend.notification.NotificationService;
import com.theadbasket.backend.notification.NotificationTone;
import com.theadbasket.backend.user.UserRepository;

/**
 * Non-{@code @Transactional} integration tests so {@code AFTER_COMMIT} listeners actually fire.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdvertiserWelcomeNotificationIntegrationTest {

    private static final String ADVERTISER_JSON = """
            {
              "companyName":"Welcome Test Foods","businessType":"CORPORATE","website":"https://welcome.in",
              "gstNumber":"","panNumber":"","addressLine1":"MG Road","addressLine2":"","landmark":"",
              "city":"Mumbai","state":"Maharashtra","pincode":"400001",
              "firstName":"Rohan","lastName":"Kapoor","contactDesignation":"Head of Marketing",
              "contactEmail":"%s","contactPhone":"+91 98200 11223",
              "accountEmail":"%s","password":"StrongPassword1!",
              "industries":["FMCG"],"acceptedTerms":true,
              "project":{
                "title":"Summer Launch 2026","description":"City wide launch",
                "targetAudience":"Commuters","targetLocation":"Mumbai",
                "startDate":"2026-06-01","endDate":"2026-06-30","duration":"1 month",
                "budgetMinValue":2,"budgetMinUnit":"lakh","budgetMaxValue":5,"budgetMaxUnit":"lakh",
                "flexibleBudget":true,"quotationsRequired":3,"agencyPreferences":["open"]
              }
            }""";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AdvertiserProfileRepository profileRepository;

    @Autowired
    private CampaignBriefRepository briefRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @MockitoSpyBean
    private NotificationService notificationService;

    @AfterEach
    void cleanUp() {
        notificationRepository.deleteAll();
        briefRepository.deleteAll();
        profileRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void registrationEmitsOnboardingIndigoWelcomeNotificationAfterCommit() throws Exception {
        String payload = ADVERTISER_JSON.formatted("adv.welcome@example.com", "adv.welcome@example.com");

        mockMvc.perform(post("/api/auth/register/advertiser")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated());

        var notifications = notificationRepository.findAll();
        assertThat(notifications).hasSize(1);
        var notif = notifications.getFirst();
        assertThat(notif.getCategory()).isEqualTo(NotificationCategory.ONBOARDING);
        assertThat(notif.getTone()).isEqualTo(NotificationTone.INDIGO);
        assertThat(notif.isRead()).isFalse();
        assertThat(notif.getTargetUrl()).isEqualTo("/advertisers/dashboard?tab=campaigns");
        assertThat(notif.getMessage()).contains("Summer Launch 2026");
    }

    @Test
    void notificationFailureDoesNotFailOrRollBackAdvertiserRegistration() throws Exception {
        doThrow(new RuntimeException("Simulated notification DB error"))
                .when(notificationService)
                .createNotification(any(), anyString(), anyString(), any(), any(), anyString());

        String payload = ADVERTISER_JSON.formatted("adv.failnotif@example.com", "adv.failnotif@example.com");

        mockMvc.perform(post("/api/auth/register/advertiser")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated());

        assertThat(userRepository.count()).isEqualTo(1);
        assertThat(profileRepository.count()).isEqualTo(1);
        assertThat(briefRepository.count()).isEqualTo(1);
    }

    @Test
    void longBriefTitleIsTruncatedToFit500CharColumn() {
        String veryLongTitle = "A".repeat(600);
        String msg = AdvertiserWelcomeNotificationListener.buildMessage(veryLongTitle);
        assertThat(msg.length()).isLessThanOrEqualTo(500);
        assertThat(msg).endsWith("...\" has been submitted for review.");
    }
}
