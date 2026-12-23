# Full-Stack Technical Document: Advertiser Profile & Campaign Media Upload Pipeline (`V15`)

- **PR Link / Ticket:** [PR #145](https://github.com/Advertisement-Market/advertisement/pull/145) · Closes [#135](https://github.com/Advertisement-Market/advertisement/issues/135)
- **Branch:** `feat/advertiser-media-upload` (branched from `master` @ `9e3793e`)
- **Author:** @vedant
- **Date:** 2026-12-23
- **Scope:** `backend/src/main/java/com/theadbasket/backend/advertiser`, `backend/src/main/java/com/theadbasket/backend/common/storage`, `backend/src/main/java/com/theadbasket/backend/security`, `backend/src/main/resources/db/migration/V15__advertiser_media.sql`, `frontend/src/features/advertiser`, `frontend/src/features/register`, `frontend/src/pages/AdvertiserRegister`, `frontend/src/pages/AdvertiserDashboard`, `frontend/src/pages/NewCampaignBrief`, `docs/architecture/database-migrations.md`

---

## 1. Overview & Problem Statement

Before this PR:
1. Advertiser profile media (logo, company profile/brochure, registration & MSME certificates) and campaign brief attachments (images, videos, product brochures, brand guidelines, design files, additional docs) were not persisted to the backend `ObjectStore` / `FileStorageService` pipeline.
2. Frontend upload accept lists and hints permitted formats (`SVG`, `WebP`, `PPT`, `DOC`) that `LocalFileStorageService` rejects (`415 UNSUPPORTED_MEDIA_TYPE`), and size limits were inconsistent across client and server.
3. Campaign attachments lived inside the Advertiser Registration form instead of the New/Edit Campaign wizard, causing selected files to be discarded on submit.
4. `SecurityConfig` only denied `/api/media/documents/**`, leaving `/api/media/private/**` unguarded against probing.
5. Private document previews attempted to open `/raw` URLs directly in a new tab without the `Authorization: Bearer <jwt>` header, returning `401 AUTHENTICATION_REQUIRED`.
6. Deleting a draft campaign brief did not clean up associated physical files, and the orphan cleanup job only scanned Owner billboard prefixes (`billboards/`, `documents/`).

### Key Objectives
- Add Flyway **`V15__advertiser_media.sql`** with `advertiser_media` and `campaign_brief_media` tables.
- Implement ownership-scoped backend upload, list, delete, and authenticated raw download pipelines for both Advertiser Profile media and Campaign Brief media, using `FileStorageService` / `ObjectStore` exclusively (zero `java.nio.file.*` outside `common.storage.local`, enforced by ArchUnit).
- Harden `SecurityConfig` by denying `/api/media/private/**`.
- Share transaction-aware cleanup logic via `TransactionStorageCleanup` (`deleteAfterCommit` / `deleteOnRollback`).
- Enforce campaign media per-category caps (`IMAGES: 10`, `VIDEO: 3`, docs: `5`), editability guards (`409 CAMPAIGN_NOT_EDITABLE`), and physical cleanup inside `CampaignBriefService.deleteDraft(...)`.
- Extend scheduled orphan cleanup with `AdvertiserOrphanedMediaCleanupJob` covering `advertisers/`, `private/advertisers/`, `campaigns/`, and `private/campaigns/`.
- Wire post-registration uploads onto `SuccessScreen` (preventing duplicate `registerAdvertiser` `409` retries), move Campaign Attachments to the New/Edit Campaign wizard using the Owner-style `UploadZone` with PDF support and live previews, display saved attachments in `CampaignDetailDrawer`, and open private PDFs/docs via a popup-blocker-safe authenticated blob viewer.

---

## 2. Database Changes (`V15`)

File: `backend/src/main/resources/db/migration/V15__advertiser_media.sql`

- **`advertiser_media`** — profile-scoped media/document assets:
  - Foreign key to `advertiser_profiles(id)` (`ON DELETE CASCADE`)
  - Unique constraints on `(profile_id, category)` and `(profile_id, upload_id)` for replacement & idempotent retries
  - Stores `category`, `storage_key`, `upload_id`, `original_name`, `content_type`, `file_size_bytes`, `is_private`, timestamps
- **`campaign_brief_media`** — brief-scoped attachments:
  - Foreign key to `campaign_briefs(id)` (`ON DELETE CASCADE`)
  - Unique constraint on `(brief_id, upload_id)` for idempotent retries
  - Stores `category` (`IMAGES`, `VIDEO`, `PRODUCT_BROCHURE`, `BRAND_GUIDELINES`, `DESIGN_FILES`, `ADDITIONAL_DOCS`), `storage_key`, `upload_id`, `original_name`, `content_type`, `file_size_bytes`, `is_private`, timestamps
- Documentation updated in [`docs/architecture/database-migrations.md`](../architecture/database-migrations.md).

---

## 3. Changed Files

### Backend (`backend/src/main/java/com/theadbasket/backend/`)
- `security/SecurityConfig.java`: Denied `/api/media/private/**`.
- `common/storage/TransactionStorageCleanup.java` *(new)*: Shared `deleteAfterCommit` and `deleteOnRollback` helpers built on `TransactionSynchronizationManager`.
- `advertiser/AdvertiserMedia.java`, `AdvertiserMediaCategory.java`, `AdvertiserMediaRepository.java`, `AdvertiserMediaService.java`, `AdvertiserMediaController.java`, `dto/AdvertiserMediaResponse.java` *(new)*: Complete profile media pipeline including `deleteAllMediaForProfile(Long profileId)` cleanup hook.
- `advertiser/CampaignBriefMedia.java`, `CampaignMediaCategory.java`, `CampaignBriefMediaRepository.java`, `CampaignMediaService.java`, `CampaignMediaController.java`, `dto/CampaignMediaResponse.java` *(new)*: Complete campaign brief media pipeline with:
  - `CampaignMediaCategory.maxCount()` (`IMAGES=10`, `VIDEO=3`, docs=`5`) and `countByBriefIdAndCategory` returning `MEDIA_CAP_EXCEEDED`.
  - `brief.getStatus().isEditable()` guard returning `409 CAMPAIGN_NOT_EDITABLE` on upload and delete.
  - `deleteAllMediaForBrief(Long briefId)` cleanup hook.
- `advertiser/CampaignBriefService.java`: Injected `CampaignMediaService` and invoked `deleteAllMediaForBrief(campaignId)` inside `deleteDraft(...)` before `campaignBriefRepository.delete(brief)`.
- `advertiser/AdvertiserProfileRepository.java` & `advertiser/CampaignBriefRepository.java`: Added batched `findExistingIds(Collection<Long> ids)` JPQL queries.
- `advertiser/AdvertiserOrphanedMediaCleanupJob.java` *(new)*: Scheduled sweep for `advertisers/`, `private/advertisers/`, `campaigns/`, and `private/campaigns/` matching Owner safety controls (`dryRun=true` default, grace period, canonical positive IDs, 500-ID DB batches, circuit breaker, zero `java.nio.file.*` imports).

### Frontend (`frontend/src/`)
- `features/advertiser/advertiserApi.js`: Added profile & campaign media endpoints and `openPrivateMedia(url)` (pre-opens blank tab synchronously to avoid popup blockers, fetches blob via Axios with Bearer JWT, sets `win.opener = null` and navigates to blob URL, closes tab on error, revokes object URL after 60s).
- `lib/config.js`: Aligned upload size constants (`10MB` images, `20MB` documents, `50MB` video) with backend `LocalFileStorageService`.
- `features/register/widgets/uploads.jsx`: Restricted `LogoUpload` accepted formats/hints to PNG/JPG (max `10MB`) with live previews.
- `pages/AdvertiserRegister/AdvertiserRegister.jsx` & `steps.jsx`: Post-201 upload queue on `SuccessScreen` with per-file progress, inline retry buttons, and Settings fallback; moved Campaign Attachments section out of registration.
- `pages/AdvertiserDashboard/AdvertiserMediaCard.jsx` *(new)*: Settings UI for viewing, replacing, and deleting advertiser profile media.
- `pages/NewCampaignBrief/CampaignMediaSection.jsx` *(new)* & `pages/OwnerRegister/widgets.jsx`: Reused Owner-style `UploadZone` in the campaign wizard with PDF support (`isDocument` includes all campaign document categories) and live previews.
- `pages/AdvertiserDashboard/components/CampaignDetailDrawer.jsx`: Fetches and renders saved campaign attachments (authenticated viewer for private docs, direct link for public media), deriving loading state without synchronous `setState` in `useEffect`.

### Tests
- Backend: `AdvertiserMediaServiceTest`, `AdvertiserMediaControllerTest`, `CampaignMediaServiceTest` (routing, idempotency, ownership, caps, non-editable `409`), `CampaignMediaControllerTest`, `CampaignBriefServiceTest` (`deleteDraft` removes media before deleting brief), `AdvertiserOrphanedMediaCleanupJobTest`, plus existing `OrphanedMediaCleanupJobTest` and `StorageArchitectureTest`.
- Frontend: `AdvertiserMediaCard.test.jsx`, `AdvertiserRegister.test.jsx`, `NewCampaignBrief.test.jsx`, `AdvertiserDashboard.campaigns.test.jsx`.

---

## 4. Commit History (13 incremental commits)

1. `de531fc` — `feat(db,security): add V15 advertiser_media migration and deny /api/media/private/**`
2. `5b70467` — `feat(advertiser): add AdvertiserMedia entity, service, controller, and tests`
3. `119f6cd` — `feat(advertiser): add media API, size limits, and AdvertiserMediaCard in Settings`
4. `93fd60b` — `feat(advertiser): wire post-registration uploads and move Campaign Attachments to wizard`
5. `d69071f` — `feat(db,docs): add campaign_brief_media table to V15 and update migration ledger`
6. `fb10475` — `feat(advertiser): add CampaignMedia backend pipeline and tests`
7. `73b0de3` — `feat(advertiser): wire Owner-style UploadZone campaign attachments with PDF support`
8. `084b8c7` — `fix(advertiser): add live previews and authenticated private PDF viewer`
9. `fb8a9e7` — `refactor(storage): extract TransactionStorageCleanup helper`
10. `3f6903b` — `fix(advertiser): enforce campaign media caps, editability guard, and draft delete cleanup`
11. `44d95ce` — `feat(storage): extend orphan media cleanup for advertiser and campaign prefixes`
12. `92e9c83` — `fix(advertiser): prevent popup blockers in openPrivateMedia and show attachments in CampaignDetailDrawer`
13. `72484bf` — `style(frontend): format media upload components`

---

## 5. Verification

- **Backend:** `mvn -f backend/pom.xml -Dtest=AdvertiserMediaServiceTest,AdvertiserMediaControllerTest,CampaignMediaServiceTest,CampaignMediaControllerTest,CampaignBriefServiceTest,OrphanedMediaCleanupJobTest,AdvertiserOrphanedMediaCleanupJobTest,StorageArchitectureTest test` — **33 run, 0 failures, 0 errors, 1 skipped** (Windows symlink test).
- **Frontend:**
  - Vitest (`AdvertiserMediaCard`, `AdvertiserRegister`, `NewCampaignBrief`, `AdvertiserDashboard.campaigns`) — **4/4 files, 25/25 tests passed** (`AdvertiserDashboard.campaigns` re-verified `9/9` after ESLint fix).
  - `npm --prefix frontend run lint` — **passed (0 errors, 0 warnings)**.
  - `npm --prefix frontend run build` — **passed**.

---

## 6. Rollout & Notes

- **Restart backend** after pulling so Flyway applies `V15__advertiser_media.sql`.
- `AdvertiserOrphanedMediaCleanupJob` defaults to **`dryRun=true`** (`app.media.orphan-cleanup-dry-run`), matching Owner's `OrphanedMediaCleanupJob`.
- Future work (out of scope): wire `AdvertiserMediaService.deleteAllMediaForProfile` once advertiser profile/account deletion endpoints are introduced, and optionally clean up existing `act(...)` stderr warnings in registration/campaign tests.
