package com.theadbasket.backend.advertiser;

import java.util.List;

import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.theadbasket.backend.advertiser.dto.CampaignMediaResponse;
import com.theadbasket.backend.security.AuthenticatedUser;

/**
 * Ownership-scoped attachment endpoints for advertiser campaign briefs.
 * Restricted to {@code ROLE_ADVERTISER} by {@code SecurityConfig}.
 */
@RestController
@RequestMapping("/api/advertiser/campaigns/{campaignId}/media")
public class CampaignMediaController {

    private final CampaignMediaService campaignMediaService;

    public CampaignMediaController(CampaignMediaService campaignMediaService) {
        this.campaignMediaService = campaignMediaService;
    }

    @GetMapping
    public List<CampaignMediaResponse> listMedia(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long campaignId) {
        return campaignMediaService.listMedia(principal.id(), campaignId);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CampaignMediaResponse> uploadMedia(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long campaignId,
            @RequestParam("category") CampaignMediaCategory category,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "uploadId", required = false) String uploadId) {
        CampaignMediaResponse saved =
                campaignMediaService.uploadMedia(principal.id(), campaignId, category, file, uploadId);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @DeleteMapping("/{mediaId}")
    public ResponseEntity<Void> deleteMedia(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long campaignId,
            @PathVariable Long mediaId) {
        campaignMediaService.deleteMedia(principal.id(), campaignId, mediaId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{mediaId}/raw")
    public ResponseEntity<Resource> downloadRaw(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable Long campaignId,
            @PathVariable Long mediaId) {
        CampaignMediaService.RawCampaignMediaResource resource =
                campaignMediaService.openPrivateMedia(principal.id(), campaignId, mediaId);
        String contentType = resource.media().getContentType() != null
                ? resource.media().getContentType()
                : MediaType.APPLICATION_OCTET_STREAM_VALUE;
        String safeName = sanitizeFilename(resource.media().getOriginalName());

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .header(HttpHeaders.CONTENT_TYPE, contentType)
                .header(HttpHeaders.CONTENT_LENGTH, String.valueOf(resource.stored().contentLength()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + safeName + "\"")
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                .body(new InputStreamResource(resource.stored().stream()));
    }

    private String sanitizeFilename(String name) {
        if (name == null || name.isBlank()) {
            return "document";
        }
        return name.replaceAll("[^A-Za-z0-9._-]", "_");
    }
}
