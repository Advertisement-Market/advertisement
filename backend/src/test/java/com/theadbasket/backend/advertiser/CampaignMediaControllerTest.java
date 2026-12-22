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

import com.theadbasket.backend.advertiser.dto.CampaignMediaResponse;
import com.theadbasket.backend.common.storage.ObjectStore;
import com.theadbasket.backend.security.AuthenticatedUser;
import com.theadbasket.backend.user.Role;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CampaignMediaControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CampaignMediaService campaignMediaService;

    private UsernamePasswordAuthenticationToken authAs(long id, Role role) {
        AuthenticatedUser principal = new AuthenticatedUser(id, "adv@example.com", role);
        return new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + role.name())));
    }

    @Test
    void enforcesAuthAndAdvertiserRole() throws Exception {
        mockMvc.perform(get("/api/advertiser/campaigns/21/media"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/advertiser/campaigns/21/media")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(1L, Role.OWNER))))
                .andExpect(status().isForbidden());
    }

    @Test
    void listsUploadsAndDeletesCampaignMedia() throws Exception {
        CampaignMediaResponse item = new CampaignMediaResponse(
                7L, 21L, "IMAGES", "hero.png", "image/jpeg", 1024L, false,
                "/api/media/campaigns/21/hero.jpg", Instant.now());

        Mockito.when(campaignMediaService.listMedia(5L, 21L)).thenReturn(List.of(item));
        Mockito.when(campaignMediaService.uploadMedia(
                Mockito.eq(5L),
                Mockito.eq(21L),
                Mockito.eq(CampaignMediaCategory.IMAGES),
                Mockito.any(),
                Mockito.eq("u-1")))
                .thenReturn(item);

        mockMvc.perform(get("/api/advertiser/campaigns/21/media")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(5L, Role.ADVERTISER))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].category").value("IMAGES"));

        MockMultipartFile file = new MockMultipartFile("file", "hero.png", "image/png", new byte[]{1, 2});
        mockMvc.perform(multipart("/api/advertiser/campaigns/21/media")
                        .file(file)
                        .param("category", "IMAGES")
                        .param("uploadId", "u-1")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(5L, Role.ADVERTISER))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(7));

        mockMvc.perform(delete("/api/advertiser/campaigns/21/media/7")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(5L, Role.ADVERTISER))))
                .andExpect(status().isNoContent());
    }

    @Test
    void streamsPrivateCampaignDocumentWithSecurityHeaders() throws Exception {
        byte[] bytes = "%PDF-1.4".getBytes(StandardCharsets.UTF_8);
        CampaignBriefMedia media = new CampaignBriefMedia();
        media.setOriginalName("brand guide.pdf");
        media.setContentType("application/pdf");
        media.setPrivate(true);
        ObjectStore.StoredObject stored = new ObjectStore.StoredObject(
                new ByteArrayInputStream(bytes), "application/pdf", bytes.length);

        Mockito.when(campaignMediaService.openPrivateMedia(5L, 21L, 8L))
                .thenReturn(new CampaignMediaService.RawCampaignMediaResource(media, stored));

        mockMvc.perform(get("/api/advertiser/campaigns/21/media/8/raw")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(5L, Role.ADVERTISER))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store, private"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; sandbox"))
                .andExpect(header().string("Content-Disposition", "inline; filename=\"brand_guide.pdf\""));
    }
}
