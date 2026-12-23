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
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import com.theadbasket.backend.advertiser.dto.AdvertiserMediaResponse;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.common.storage.FileStorageService;

class AdvertiserMediaServiceTest {

    private AdvertiserProfileRepository profileRepository;
    private AdvertiserMediaRepository mediaRepository;
    private FileStorageService fileStorageService;
    private AdvertiserMediaService service;

    @BeforeEach
    void setUp() {
        profileRepository = mock(AdvertiserProfileRepository.class);
        mediaRepository = mock(AdvertiserMediaRepository.class);
        fileStorageService = mock(FileStorageService.class);
        service = new AdvertiserMediaService(profileRepository, mediaRepository, fileStorageService);
    }

    private AdvertiserProfile profileWithId(long id) throws Exception {
        AdvertiserProfile profile = new AdvertiserProfile();
        Field f = AdvertiserProfile.class.getDeclaredField("id");
        f.setAccessible(true);
        f.set(profile, id);
        return profile;
    }

    private AdvertiserMedia mediaWith(long id, AdvertiserMediaCategory category, String key, boolean isPrivate)
            throws Exception {
        AdvertiserMedia m = new AdvertiserMedia();
        Field f = AdvertiserMedia.class.getDeclaredField("id");
        f.setAccessible(true);
        f.set(m, id);
        m.setCategory(category);
        m.setStorageKey(key);
        m.setOriginalName("asset.png");
        m.setContentType(isPrivate ? "application/pdf" : "image/png");
        m.setFileSizeBytes(1234L);
        m.setPrivate(isPrivate);
        return m;
    }

    @Test
    void uploadLogoStoresPublicImageAndReturnsPublicUrl() throws Exception {
        AdvertiserProfile profile = profileWithId(7L);
        when(profileRepository.findByUserId(42L)).thenReturn(Optional.of(profile));
        when(mediaRepository.findByProfileIdAndUploadId(7L, "up-1")).thenReturn(Optional.empty());
        when(mediaRepository.findByProfileIdAndCategory(7L, AdvertiserMediaCategory.LOGO))
                .thenReturn(Optional.empty());
        when(fileStorageService.storeImage(eq("advertisers/7"), any(), any(String.class)))
                .thenReturn(new FileStorageService.StoredFile(
                        "advertisers/7/abc.jpg", "logo.png", "image/jpeg", 2048L, 400, 400));
        when(mediaRepository.saveAndFlush(any(AdvertiserMedia.class))).thenAnswer(inv -> {
            AdvertiserMedia m = inv.getArgument(0);
            Field f = AdvertiserMedia.class.getDeclaredField("id");
            f.setAccessible(true);
            f.set(m, 99L);
            return m;
        });

        MockMultipartFile file = new MockMultipartFile("file", "logo.png", "image/png", new byte[]{1, 2, 3});
        AdvertiserMediaResponse res = service.uploadMedia(42L, AdvertiserMediaCategory.LOGO, file, "up-1");

        assertThat(res.id()).isEqualTo(99L);
        assertThat(res.category()).isEqualTo("LOGO");
        assertThat(res.isPrivate()).isFalse();
        assertThat(res.url()).isEqualTo("/api/media/advertisers/7/abc.jpg");
        verify(fileStorageService).storeImage(
                eq("advertisers/7"), any(), argThat(name -> name != null && !name.equals("logo.png")));
    }

    @Test
    void uploadCompanyProfileStoresPrivateDocumentAndReplacesOldFile() throws Exception {
        AdvertiserProfile profile = profileWithId(7L);
        AdvertiserMedia existing = mediaWith(10L, AdvertiserMediaCategory.COMPANY_PROFILE,
                "private/advertisers/7/old.pdf", true);
        when(profileRepository.findByUserId(42L)).thenReturn(Optional.of(profile));
        when(mediaRepository.findByProfileIdAndUploadId(7L, "up-2")).thenReturn(Optional.empty());
        when(mediaRepository.findByProfileIdAndCategory(7L, AdvertiserMediaCategory.COMPANY_PROFILE))
                .thenReturn(Optional.of(existing));
        when(fileStorageService.storeDocument(eq("private/advertisers/7"), any(), any(String.class)))
                .thenReturn(new FileStorageService.StoredFile(
                        "private/advertisers/7/new.pdf", "deck.pdf", "application/pdf", 5000L, null, null));
        when(mediaRepository.saveAndFlush(any(AdvertiserMedia.class))).thenAnswer(inv -> inv.getArgument(0));

        MockMultipartFile file = new MockMultipartFile("file", "deck.pdf", "application/pdf", new byte[]{1, 2});
        AdvertiserMediaResponse res =
                service.uploadMedia(42L, AdvertiserMediaCategory.COMPANY_PROFILE, file, "up-2");

        assertThat(res.isPrivate()).isTrue();
        assertThat(res.url()).isEqualTo("/api/advertiser/profile/media/10/raw");
        verify(fileStorageService).storeDocument(
                eq("private/advertisers/7"), any(), argThat(name -> name != null && !name.equals("deck.pdf")));
        verify(fileStorageService).deleteQuietly("private/advertisers/7/old.pdf");
    }

    @Test
    void uploadWithDuplicateUploadIdReturnsExistingAssetIdempotently() throws Exception {
        AdvertiserProfile profile = profileWithId(7L);
        AdvertiserMedia existing = mediaWith(15L, AdvertiserMediaCategory.LOGO, "advertisers/7/logo.jpg", false);
        when(profileRepository.findByUserId(42L)).thenReturn(Optional.of(profile));
        when(mediaRepository.findByProfileIdAndUploadId(7L, "same-id")).thenReturn(Optional.of(existing));

        MockMultipartFile file = new MockMultipartFile("file", "logo.png", "image/png", new byte[]{1});
        AdvertiserMediaResponse res = service.uploadMedia(42L, AdvertiserMediaCategory.LOGO, file, "same-id");

        assertThat(res.id()).isEqualTo(15L);
        verify(fileStorageService, never()).storeImage(any(), any(), any());
    }

    @Test
    void uploadRejectsEmptyFile() {
        MockMultipartFile empty = new MockMultipartFile("file", "empty.png", "image/png", new byte[0]);
        assertThatThrownBy(() -> service.uploadMedia(42L, AdvertiserMediaCategory.LOGO, empty, null))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void deleteMediaThrowsNotFoundWhenNotOwned() throws Exception {
        AdvertiserProfile profile = profileWithId(7L);
        when(profileRepository.findByUserId(42L)).thenReturn(Optional.of(profile));
        when(mediaRepository.findByIdAndProfileId(999L, 7L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.deleteMedia(42L, 999L))
                .isInstanceOf(ResourceNotFoundException.class)
                .extracting(ex -> ((ResourceNotFoundException) ex).getErrorCode())
                .isEqualTo(ErrorCode.MEDIA_NOT_FOUND);
    }

    @Test
    void deleteAllMediaForProfileDeletesDbRowsAndStorageKeys() throws Exception {
        AdvertiserMedia logo = mediaWith(1L, AdvertiserMediaCategory.LOGO, "advertisers/7/a.jpg", false);
        AdvertiserMedia doc = mediaWith(2L, AdvertiserMediaCategory.COMPANY_PROFILE,
                "private/advertisers/7/b.pdf", true);
        when(mediaRepository.findByProfileIdOrderByCreatedAtAsc(7L)).thenReturn(List.of(logo, doc));

        service.deleteAllMediaForProfile(7L);

        verify(mediaRepository).deleteAll(List.of(logo, doc));
        verify(fileStorageService).deleteQuietly("advertisers/7/a.jpg");
        verify(fileStorageService).deleteQuietly("private/advertisers/7/b.pdf");
    }
}
