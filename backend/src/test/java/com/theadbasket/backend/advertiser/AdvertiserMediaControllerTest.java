package com.theadbasket.backend.advertiser;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.theadbasket.backend.advertiser.dto.AdvertiserMediaResponse;
import com.theadbasket.backend.common.storage.ObjectStore;
import com.theadbasket.backend.security.AuthenticatedUser;
import com.theadbasket.backend.user.Role;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdvertiserMediaControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AdvertiserMediaService advertiserMediaService;

    private UsernamePasswordAuthenticationToken authAs(long id, Role role) {
        AuthenticatedUser principal = new AuthenticatedUser(id, "user@example.com", role);
        return new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + role.name())));
    }

    @Test
    void unauthenticatedRequestsReturn401() throws Exception {
        mockMvc.perform(get("/api/advertiser/profile/media"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void ownerRoleIsForbiddenFromAdvertiserMediaEndpoints() throws Exception {
        mockMvc.perform(get("/api/advertiser/profile/media")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(1L, Role.OWNER))))
                .andExpect(status().isForbidden());
    }

    @Test
    void publicPrivateMediaPrefixIsDeniedBySecurityConfig() throws Exception {
        mockMvc.perform(get("/api/media/private/advertisers/1/secret.pdf"))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void listsAndUploadsAndDeletesMediaForAdvertiser() throws Exception {
        AdvertiserMediaResponse logo = new AdvertiserMediaResponse(
                10L, "LOGO", "logo.png", "image/jpeg", 2048L, false,
                "/api/media/advertisers/1/logo.jpg", Instant.now());

        Mockito.when(advertiserMediaService.listMedia(5L)).thenReturn(List.of(logo));
        Mockito.when(advertiserMediaService.uploadMedia(
                Mockito.eq(5L),
                Mockito.eq(AdvertiserMediaCategory.LOGO),
                Mockito.any(),
                Mockito.eq("u-1")))
                .thenReturn(logo);

        mockMvc.perform(get("/api/advertiser/profile/media")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(5L, Role.ADVERTISER))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].category").value("LOGO"))
                .andExpect(jsonPath("$[0].url").value("/api/media/advertisers/1/logo.jpg"));

        MockMultipartFile file = new MockMultipartFile("file", "logo.png", "image/png", new byte[]{1, 2, 3});
        mockMvc.perform(multipart("/api/advertiser/profile/media")
                        .file(file)
                        .param("category", "LOGO")
                        .param("uploadId", "u-1")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(5L, Role.ADVERTISER))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(10));

        mockMvc.perform(delete("/api/advertiser/profile/media/10")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(5L, Role.ADVERTISER))))
                .andExpect(status().isNoContent());
    }

    @Test
    void streamsPrivateDocumentWithSecurityHeaders() throws Exception {
        byte[] bytes = "%PDF-1.4".getBytes(StandardCharsets.UTF_8);
        AdvertiserMedia media = new AdvertiserMedia();
        media.setCategory(AdvertiserMediaCategory.COMPANY_PROFILE);
        media.setOriginalName("company profile.pdf");
        media.setContentType("application/pdf");
        media.setPrivate(true);
        ObjectStore.StoredObject stored = new ObjectStore.StoredObject(
                new ByteArrayInputStream(bytes), "application/pdf", bytes.length);

        Mockito.when(advertiserMediaService.openPrivateMedia(5L, 20L))
                .thenReturn(new AdvertiserMediaService.RawMediaResource(media, stored));

        mockMvc.perform(get("/api/advertiser/profile/media/20/raw")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(5L, Role.ADVERTISER))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store, private"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; sandbox"))
                .andExpect(header().string("Content-Disposition", "inline; filename=\"company_profile.pdf\""));
    }
}
