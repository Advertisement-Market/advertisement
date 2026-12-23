package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.lang.reflect.Field;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import com.theadbasket.backend.advertiser.dto.CampaignMediaResponse;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ConflictException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.common.storage.FileStorageService;

class CampaignMediaServiceTest {

    private CampaignBriefRepository briefRepository;
    private CampaignBriefMediaRepository mediaRepository;
    private FileStorageService fileStorageService;
    private CampaignMediaService service;

    @BeforeEach
    void setUp() {
        briefRepository = mock(CampaignBriefRepository.class);
        mediaRepository = mock(CampaignBriefMediaRepository.class);
        fileStorageService = mock(FileStorageService.class);
        service = new CampaignMediaService(briefRepository, mediaRepository, fileStorageService);
    }

    private CampaignBrief briefWithId(long id) throws Exception {
        return briefWithId(id, CampaignStatus.DRAFT);
    }

    private CampaignBrief briefWithId(long id, CampaignStatus status) throws Exception {
        CampaignBrief brief = new CampaignBrief();
        brief.setStatus(status);
        Field f = CampaignBrief.class.getDeclaredField("id");
        f.setAccessible(true);
        f.set(brief, id);
        return brief;
    }

    @Test
    void routesImagesVideoAndDocumentsToCorrectStorageMethods() throws Exception {
        CampaignBrief brief = briefWithId(21L);
        when(briefRepository.findByIdAndUserId(21L, 5L)).thenReturn(Optional.of(brief));
        when(mediaRepository.findByBriefIdAndUploadId(eq(21L), any())).thenReturn(Optional.empty());
        when(mediaRepository.saveAndFlush(any(CampaignBriefMedia.class))).thenAnswer(inv -> {
            CampaignBriefMedia m = inv.getArgument(0);
            Field f = CampaignBriefMedia.class.getDeclaredField("id");
            f.setAccessible(true);
            f.set(m, 100L);
            return m;
        });

        when(fileStorageService.storeImage(eq("campaigns/21"), any(), any(String.class)))
                .thenReturn(new FileStorageService.StoredFile(
                        "campaigns/21/hero.jpg", "hero.png", "image/jpeg", 1024L, 800, 600));
        when(fileStorageService.storeVideo(eq("campaigns/21"), any(), any(String.class)))
                .thenReturn(new FileStorageService.StoredFile(
                        "campaigns/21/reel.mp4", "reel.mp4", "video/mp4", 4096L, null, null));
        when(fileStorageService.storeDocument(eq("private/campaigns/21"), any(), any(String.class)))
                .thenReturn(new FileStorageService.StoredFile(
                        "private/campaigns/21/guide.pdf", "guide.pdf", "application/pdf", 2048L, null, null));

        CampaignMediaResponse img = service.uploadMedia(5L, 21L, CampaignMediaCategory.IMAGES,
                new MockMultipartFile("file", "hero.png", "image/png", new byte[]{1}), "u-img");
        CampaignMediaResponse vid = service.uploadMedia(5L, 21L, CampaignMediaCategory.VIDEO,
                new MockMultipartFile("file", "reel.mp4", "video/mp4", new byte[]{2}), "u-vid");
        CampaignMediaResponse doc = service.uploadMedia(5L, 21L, CampaignMediaCategory.BRAND_GUIDELINES,
                new MockMultipartFile("file", "guide.pdf", "application/pdf", new byte[]{3}), "u-doc");

        assertThat(img.url()).isEqualTo("/api/media/campaigns/21/hero.jpg");
        assertThat(vid.url()).isEqualTo("/api/media/campaigns/21/reel.mp4");
        assertThat(doc.isPrivate()).isTrue();
        assertThat(doc.url()).isEqualTo("/api/advertiser/campaigns/21/media/100/raw");
        verify(fileStorageService).storeImage(
                eq("campaigns/21"), any(), argThat(name -> name != null && !name.equals("hero.png")));
        verify(fileStorageService).storeVideo(
                eq("campaigns/21"), any(), argThat(name -> name != null && !name.equals("reel.mp4")));
        verify(fileStorageService).storeDocument(
                eq("private/campaigns/21"), any(), argThat(name -> name != null && !name.equals("guide.pdf")));
    }

    @Test
    void returnsExistingMediaOnDuplicateUploadId() throws Exception {
        CampaignBrief brief = briefWithId(21L);
        CampaignBriefMedia existing = new CampaignBriefMedia();
        existing.setBrief(brief);
        existing.setCategory(CampaignMediaCategory.IMAGES);
        existing.setStorageKey("campaigns/21/dup.jpg");
        existing.setOriginalName("dup.png");
        existing.setContentType("image/jpeg");
        existing.setPrivate(false);

        when(briefRepository.findByIdAndUserId(21L, 5L)).thenReturn(Optional.of(brief));
        when(mediaRepository.findByBriefIdAndUploadId(21L, "dup-1")).thenReturn(Optional.of(existing));

        CampaignMediaResponse res = service.uploadMedia(5L, 21L, CampaignMediaCategory.IMAGES,
                new MockMultipartFile("file", "dup.png", "image/png", new byte[]{1}), "dup-1");

        assertThat(res.url()).isEqualTo("/api/media/campaigns/21/dup.jpg");
        verify(fileStorageService, never()).storeImage(any(), any(), any());
    }

    @Test
    void deleteThrowsNotFoundWhenCampaignNotOwned() {
        when(briefRepository.findByIdAndUserId(99L, 5L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.deleteMedia(5L, 99L, 1L))
                .isInstanceOf(ResourceNotFoundException.class)
                .extracting(ex -> ((ResourceNotFoundException) ex).getErrorCode())
                .isEqualTo(ErrorCode.CAMPAIGN_NOT_FOUND);
    }

    @Test
    void uploadRejectsWhenCategoryCapExceeded() throws Exception {
        CampaignBrief brief = briefWithId(21L);
        when(briefRepository.findByIdAndUserId(21L, 5L)).thenReturn(Optional.of(brief));
        when(mediaRepository.findByBriefIdAndUploadId(eq(21L), any())).thenReturn(Optional.empty());
        when(mediaRepository.countByBriefIdAndCategory(21L, CampaignMediaCategory.VIDEO))
                .thenReturn((long) CampaignMediaCategory.VIDEO.maxCount());

        assertThatThrownBy(() -> service.uploadMedia(5L, 21L, CampaignMediaCategory.VIDEO,
                new MockMultipartFile("file", "reel.mp4", "video/mp4", new byte[]{2}), "u-cap"))
                .isInstanceOf(BadRequestException.class)
                .extracting(ex -> ((BadRequestException) ex).getErrorCode())
                .isEqualTo(ErrorCode.MEDIA_CAP_EXCEEDED);
        verify(fileStorageService, never()).storeVideo(any(), any(), any());
    }

    @Test
    void uploadAndDeleteRejectNonEditableCampaign() throws Exception {
        CampaignBrief active = briefWithId(22L, CampaignStatus.ACTIVE);
        when(briefRepository.findByIdAndUserId(22L, 5L)).thenReturn(Optional.of(active));

        assertThatThrownBy(() -> service.uploadMedia(5L, 22L, CampaignMediaCategory.IMAGES,
                new MockMultipartFile("file", "hero.png", "image/png", new byte[]{1}), "u-active"))
                .isInstanceOf(ConflictException.class)
                .extracting(ex -> ((ConflictException) ex).getErrorCode())
                .isEqualTo(ErrorCode.CAMPAIGN_NOT_EDITABLE);

        assertThatThrownBy(() -> service.deleteMedia(5L, 22L, 1L))
                .isInstanceOf(ConflictException.class)
                .extracting(ex -> ((ConflictException) ex).getErrorCode())
                .isEqualTo(ErrorCode.CAMPAIGN_NOT_EDITABLE);
    }
}
