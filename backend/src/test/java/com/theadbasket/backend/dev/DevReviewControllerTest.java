package com.theadbasket.backend.dev;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;

import com.theadbasket.backend.advertiser.CampaignBrief;
import com.theadbasket.backend.advertiser.CampaignBriefRepository;
import com.theadbasket.backend.advertiser.CampaignStatus;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardMediaRepository;
import com.theadbasket.backend.owner.BillboardStatus;
import com.theadbasket.backend.owner.MediaCategory;

class DevReviewControllerTest {

    private BillboardListingRepository billboardRepo;
    private BillboardMediaRepository mediaRepo;
    private CampaignBriefRepository campaignRepo;
    private DevReviewController controller;

    @BeforeEach
    void setUp() {
        billboardRepo = mock(BillboardListingRepository.class);
        mediaRepo = mock(BillboardMediaRepository.class);
        campaignRepo = mock(CampaignBriefRepository.class);
        controller = new DevReviewController(billboardRepo, mediaRepo, campaignRepo);
    }

    private BillboardListing listingWithId(long id, BillboardStatus status) throws Exception {
        BillboardListing b = new BillboardListing();
        Field f = BillboardListing.class.getDeclaredField("id");
        f.setAccessible(true);
        f.set(b, id);
        b.setName("Screen");
        b.setAddress(Address.of("Line 1", null, null, "Mumbai", "MH", "400001"));
        b.setStartPrice(new BigDecimal("100000.00"));
        b.setStatus(status);
        return b;
    }

    @Test
    void isDoubleGatedByDevProfileAndExplicitProperty() {
        Profile profile = DevReviewController.class.getAnnotation(Profile.class);
        ConditionalOnProperty prop = DevReviewController.class.getAnnotation(ConditionalOnProperty.class);
        assertThat(profile).isNotNull();
        assertThat(profile.value()).containsExactly("dev");
        assertThat(prop).isNotNull();
        assertThat(prop.name()).containsExactly("app.dev-review.enabled");
        assertThat(prop.havingValue()).isEqualTo("true");
        assertThat(prop.matchIfMissing()).isFalse();
    }

    @Test
    void rejectAndSuspendRequireReason() throws Exception {
        BillboardListing b = listingWithId(1L, BillboardStatus.PENDING_APPROVAL);
        when(billboardRepo.findById(1L)).thenReturn(Optional.of(b));

        assertThatThrownBy(() -> controller.updateBillboard(
                1L, new DevReviewController.DevBillboardUpdateRequest(BillboardStatus.REJECTED, "  ", null)))
                .isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> controller.updateBillboard(
                1L, new DevReviewController.DevBillboardUpdateRequest(BillboardStatus.SUSPENDED, null, null)))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void approveClearsReasonsAndEnforcesDayPhotosAndFeaturedGuard() throws Exception {
        BillboardListing b = listingWithId(2L, BillboardStatus.REJECTED);
        b.setRejectionReason("Blurry");
        b.setSuspensionReason("Old");
        when(billboardRepo.findById(2L)).thenReturn(Optional.of(b));
        when(billboardRepo.saveAndFlush(any(BillboardListing.class))).thenAnswer(inv -> inv.getArgument(0));

        // Less than 2 day photos -> blocked
        when(mediaRepo.countByBillboardIdAndCategory(2L, MediaCategory.DAY_PHOTO)).thenReturn(1L);
        assertThatThrownBy(() -> controller.updateBillboard(
                2L, new DevReviewController.DevBillboardUpdateRequest(BillboardStatus.ACTIVE, null, null)))
                .isInstanceOf(BadRequestException.class)
                .extracting(ex -> ((BadRequestException) ex).getErrorCode())
                .isEqualTo(ErrorCode.MINIMUM_DAY_PHOTOS_REQUIRED);

        // 2 day photos -> activates & clears reasons
        when(mediaRepo.countByBillboardIdAndCategory(2L, MediaCategory.DAY_PHOTO)).thenReturn(2L);
        var approved = controller.updateBillboard(
                2L, new DevReviewController.DevBillboardUpdateRequest(BillboardStatus.ACTIVE, null, true));
        assertThat(approved.status()).isEqualTo(BillboardStatus.ACTIVE);
        assertThat(approved.featured()).isTrue();
        assertThat(approved.rejectionReason()).isNull();
        assertThat(approved.suspensionReason()).isNull();

        // Trying to suspend AND set featured=true in same PATCH must reject (status applied first)
        assertThatThrownBy(() -> controller.updateBillboard(
                2L, new DevReviewController.DevBillboardUpdateRequest(BillboardStatus.SUSPENDED, "Issue", true)))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void updatesCampaignStatus() {
        CampaignBrief brief = new CampaignBrief();
        brief.setTitle("Q1 Push");
        brief.setStatus(CampaignStatus.PENDING_REVIEW);
        when(campaignRepo.findById(7L)).thenReturn(Optional.of(brief));
        when(campaignRepo.saveAndFlush(any(CampaignBrief.class))).thenAnswer(inv -> inv.getArgument(0));

        var updated = controller.updateCampaign(
                7L, new DevReviewController.DevCampaignUpdateRequest(CampaignStatus.ACTIVE));
        assertThat(updated.status()).isEqualTo(CampaignStatus.ACTIVE);
    }
}
