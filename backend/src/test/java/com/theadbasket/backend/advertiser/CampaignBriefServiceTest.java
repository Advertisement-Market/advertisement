package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.lang.reflect.Field;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;

import com.theadbasket.backend.advertiser.dto.CampaignBriefUpsertRequest;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.ConflictException;
import com.theadbasket.backend.common.web.ApiError;
import com.theadbasket.backend.common.web.GlobalExceptionHandler;
import com.theadbasket.backend.user.UserRepository;

import jakarta.validation.Validation;
import jakarta.validation.Validator;

class CampaignBriefServiceTest {

    private CampaignBriefRepository briefRepository;
    private CampaignMediaService campaignMediaService;
    private CampaignBriefService service;

    @BeforeEach
    void setUp() {
        briefRepository = mock(CampaignBriefRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        campaignMediaService = mock(CampaignMediaService.class);
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        service = new CampaignBriefService(
                briefRepository, userRepository, new CampaignBriefMapper(), validator, campaignMediaService);
    }

    private CampaignBrief briefWith(CampaignStatus status, long version) throws Exception {
        CampaignBrief brief = new CampaignBrief();
        brief.setTitle("Test");
        brief.setStatus(status);
        Field versionField = CampaignBrief.class.getDeclaredField("version");
        versionField.setAccessible(true);
        versionField.set(brief, version);
        return brief;
    }

    @Test
    void draftToDraftUpdateStillRequiresAndChecksVersion() throws Exception {
        CampaignBrief draft = briefWith(CampaignStatus.DRAFT, 2L);
        when(briefRepository.findByIdAndUserId(10L, 1L)).thenReturn(Optional.of(draft));

        CampaignBriefUpsertRequest staleDraft = new CampaignBriefUpsertRequest(
                "Updated Draft", null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, false, null, null, false, 1L);

        assertThatThrownBy(() -> service.updateCampaign(1L, 10L, staleDraft))
                .isInstanceOf(ConflictException.class)
                .extracting(ex -> ((ConflictException) ex).getErrorCode())
                .isEqualTo(ErrorCode.CAMPAIGN_VERSION_CONFLICT);
    }

    @Test
    void updateOnNonEditableBriefThrowsCampaignNotEditableBeforeAfterEdit() throws Exception {
        CampaignBrief cancelled = briefWith(CampaignStatus.CANCELLED, 0L);
        when(briefRepository.findByIdAndUserId(11L, 1L)).thenReturn(Optional.of(cancelled));

        CampaignBriefUpsertRequest req = new CampaignBriefUpsertRequest(
                "Attempt Edit", null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, false, null, null, true, 0L);

        assertThatThrownBy(() -> service.updateCampaign(1L, 11L, req))
                .isInstanceOf(ConflictException.class)
                .extracting(ex -> ((ConflictException) ex).getErrorCode())
                .isEqualTo(ErrorCode.CAMPAIGN_NOT_EDITABLE);
    }

    @Test
    void globalExceptionHandlerMapsOptimisticLockingFailureTo409VersionConflict() {
        var messageSource = new org.springframework.context.support.ResourceBundleMessageSource();
        messageSource.setBasename("messages");
        GlobalExceptionHandler handler = new GlobalExceptionHandler(messageSource, null);
        MockHttpServletRequest request = new MockHttpServletRequest("PUT", "/api/advertiser/campaigns/12");

        ResponseEntity<ApiError> response = handler.handleOptimisticLockConflict(
                new OptimisticLockingFailureException("row modified"), request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().errorCode()).isEqualTo(ErrorCode.CAMPAIGN_VERSION_CONFLICT.name());
    }

    @Test
    void secondUpdateWithSameVersionFails() throws Exception {
        CampaignBrief draft = briefWith(CampaignStatus.DRAFT, 0L);
        when(briefRepository.findByIdAndUserId(12L, 1L)).thenReturn(Optional.of(draft));
        when(briefRepository.saveAndFlush(any(CampaignBrief.class))).thenAnswer(inv -> {
            CampaignBrief saved = inv.getArgument(0);
            Field versionField = CampaignBrief.class.getDeclaredField("version");
            versionField.setAccessible(true);
            versionField.set(saved, saved.getVersion() + 1);
            return saved;
        });

        CampaignBriefUpsertRequest req = new CampaignBriefUpsertRequest(
                "Title", null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, false, null, null, false, 0L);

        assertThat(service.updateCampaign(1L, 12L, req).version()).isEqualTo(1L);
        assertThatThrownBy(() -> service.updateCampaign(1L, 12L, req))
                .isInstanceOf(ConflictException.class)
                .extracting(ex -> ((ConflictException) ex).getErrorCode())
                .isEqualTo(ErrorCode.CAMPAIGN_VERSION_CONFLICT);
    }

    @Test
    void deleteDraftRemovesMediaBeforeDeletingBrief() throws Exception {
        CampaignBrief draft = briefWith(CampaignStatus.DRAFT, 0L);
        when(briefRepository.findByIdAndUserId(15L, 1L)).thenReturn(Optional.of(draft));

        service.deleteDraft(1L, 15L);

        var order = inOrder(campaignMediaService, briefRepository);
        order.verify(campaignMediaService).deleteAllMediaForBrief(15L);
        order.verify(briefRepository).delete(draft);
    }
}
