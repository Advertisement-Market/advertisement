# Database Schema & Flyway Migrations

> Living reference for **The AdBasket** relational schema and every versioned Flyway migration under [`backend/src/main/resources/db/migration/`](../../backend/src/main/resources/db/migration/).
>
> **Environment Parity:** Production runs **PostgreSQL**; local dev and CI tests run **H2 in `MODE=PostgreSQL`**. Every migration must execute cleanly on both engines.

---

## 1. Migration Ledger (`V1` – `V17`)

| Version | File | Tables Touched | Key Changes & Backfills | Related PR Docs |
| :--- | :--- | :--- | :--- | :--- |
| **V1** | `V1__init.sql` | `users`, `refresh_tokens` | Baseline auth schema: `users` (nullable `password_hash` for Google OAuth accounts, unique `email`, `idx_users_google_sub`) and `refresh_tokens` (unique `token`, FK to `users` `ON DELETE CASCADE`, `idx_refresh_tokens_user`). | — |
| **V2** | `V2__registration_profiles.sql` | `advertiser_profiles`, `advertiser_industries`, `campaign_briefs`, `campaign_brief_agency_prefs`, `owner_profiles`, `billboard_listings`, `agency_profiles`, `agency_services`, `agency_industries`, `agency_expertise_tags` | Role-specific onboarding profile tables for Advertiser, Owner, and Agency, plus collection tables and initial `campaign_briefs` & `billboard_listings` schemas. | [PR-54](../prs/PR-54-jwt-owner-registration-flow.md), [PR-59](../prs/PR-59-advertiser-module-architecture-and-registration-spec.md) |
| **V3** | `V3__normalize_schema.sql` | `users`, `refresh_tokens`, `addresses`, `advertiser_profiles`, `campaign_briefs`, `owner_profiles`, `agency_profiles` | Forward-only normalization: renames booleans/timestamps (`is_enabled`, `is_email_verified`, `is_revoked`, `created_ts`, `updated_ts`, `expiry_ts`, `password`), creates standalone `addresses` table (`idx_addresses_pincode`), backfills profile addresses via temp tracking columns, enforces `uq_advertiser_profiles_gst` (blank GST → `NULL`), adds & backfills `campaign_briefs.end_date NOT NULL`, drops legacy inline address columns. | [PR-11](../prs/PR-11-database-schema-normalization.md) |
| **V4** | `V4__index_refresh_tokens_created_ts.sql` | `refresh_tokens` | Adds `idx_refresh_tokens_created_ts` so scheduled 30-day refresh-token cleanup uses an index range scan instead of a sequential scan. | [PR-25](../prs/PR-25-refresh-token-cleanup.md) |
| **V5** | `V5__create_notifications.sql` | `notifications` | Creates shared `notifications` table (FK `user_id` → `users` `ON DELETE CASCADE`) with indexes `(user_id, created_ts DESC)` and `(user_id, is_read)`. | [PR-27](../prs/PR-27-generic-notifications-platform.md) |
| **V6** | `V6__billboard_config_driven_types.sql` | `billboard_listings` | Adds `type_other`, `traffic_type_other`, `audience_type_other` (`VARCHAR(120)`). Backfills legacy free-text labels to canonical enum codes (`BillboardType`, `TrafficType`, `AudienceType`); unknown strings preserved in `*_other` with code `OTHER`. | [PR-29](../prs/PR-29-config-driven-billboard-lovs.md) |
| **V7** | `V7__billboard_facing_direction_lov.sql` | `billboard_listings` | Normalizes `facing` free text to `FacingDirection` compass enum codes (`NORTH`, `NORTH_EAST`, …, `NORTH_WEST`). Unrecognized legacy values default to `NORTH`. | [PR-30](../prs/PR-30-static-lov-facing-direction.md) |
| **V8** | `V8__billboard_min_booking_split.sql` | `billboard_listings` | Splits free-text `min_booking` into `min_booking_value`, `min_booking_unit`, and normalized `min_booking_days` (`NOT NULL`), backfills legacy dropdown values, and drops `min_booking`. | [PR-33](../prs/PR-33-min-booking-duration-split.md) |
| **V9** | `V9__create_billboard_media.sql` | `billboard_listings`, `billboard_media` | Adds `status` (default `'DRAFT'`, legacy rows backfilled to `'ACTIVE'`), `rejection_reason`, `suspension_reason` + `idx_billboard_listings_status`. Creates `billboard_media` with `uq_billboard_media_upload_id (billboard_id, upload_id)` and portable single-cover unique index `uq_billboard_media_cover (billboard_id, is_cover)` (`TRUE` or `NULL`). | [PR-39](../prs/PR-39-owner-billboard-media-pipeline.md), [PR-48](../prs/PR-48-in-form-cover-photo-selection-media-previews-lightbox.md), [Media Pipeline](media-pipeline.md) |
| **V10** | `V10__create_billboard_availability_blocks.sql` | `billboard_availability_blocks` | Creates availability calendar blocks (`OWNER_BLOCKED`, `CONFIRMED_BOOKING`, `BOOKING_HOLD`) with date-order, block-type, and hold-expiry `CHECK` constraints plus 4 lookup indexes. Documents optional PostgreSQL-only `btree_gist` exclusion constraint. | [PR-47](../prs/PR-47-billboard-availability-calendar-and-sync-pipeline.md) |
| **V11** | `V11__create_billboard_pricing_packages.sql` | `billboard_pricing_packages` | Creates duration-based pricing packages (`CHECK` rate/duration > 0, `uq_billboard_package_duration (billboard_id, duration_days)`). Idempotently backfills base minimum-duration package for legacy listings. | [PR-66](../prs/PR-66-billboard-pricing-packages-persistence.md) |
| **V12** | `V12__create_owner_notification_preferences.sql` | `owner_notification_preferences` | Creates per-owner notification toggles (`uq_owner_notif_prefs (owner_id)`, FK → `owner_profiles` `ON DELETE CASCADE`). Rows are created lazily on first `PUT`. | [PR-72](../prs/PR-72-owner-profile-persistence.md) |
| **V13** | `V13__campaign_brief_lifecycle.sql` | `campaign_briefs` | Adds `status` (default `'PENDING_REVIEW'`), `updated_ts`, `budget_min_amount`, `budget_max_amount`, `version` (`@Version` optimistic locking). Relaxes `NOT NULL` on fields optional in `DRAFT` briefs (`description`, `target_audience`, `target_location`, `start_date`, `end_date`, `duration`). Safely backfills normalized INR budget amounts and adds `idx_campaign_briefs_user_status`. | [PR-137](../prs/PR-137-advertiser-campaign-brief-management.md) |
| **V14** | `V14__campaign_brief_traffic_audience_lov.sql` | `campaign_briefs`, `campaign_brief_target_states`, `campaign_brief_target_cities` | Adds nullable `traffic_type`, `traffic_type_other`, `audience_type`, `audience_type_other` (reusing Owner's `TrafficType` / `AudienceType` enums), `duration_days INTEGER` (`CHECK duration_days IS NULL OR duration_days > 0`), `coverage_scope`, `target_area_note`, and target state/city collection tables. Backfills `audience_type` / `audience_type_other` and `duration_days`. Adds indexes for `(traffic_type, audience_type)`, `coverage_scope`, and child `brief_id` FKs. | [PR-144](../prs/PR-144-advertiser-campaign-wizard-and-v14-lovs.md) |
| **V15** | `V15__advertiser_media.sql` | `advertiser_media`, `campaign_brief_media` | Stores advertiser profile assets (`LOGO`, `COMPANY_PROFILE`, `REG_CERTIFICATE`, `MSME_CERTIFICATE`) with unique `(profile_id, category)` and campaign brief attachments (`IMAGES`, `PRODUCT_BROCHURE`, `BRAND_GUIDELINES`, `VIDEO`, `DESIGN_FILES`, `ADDITIONAL_DOCS`) supporting multiple files per category. Both enforce idempotent `upload_id` uniqueness. | — *(Issue #135 branch)* |
| **V16** | `V16__billboard_showcase_featured.sql` | `billboard_listings` | Adds `is_featured BOOLEAN NOT NULL DEFAULT FALSE` (editorial flag for the public HomePage showcase; the application clears it whenever a listing leaves `ACTIVE`) plus indexes `idx_billboard_listings_status_featured (status, is_featured, created_ts DESC)` and `idx_billboard_listings_status_created (status, created_ts DESC)` for `GET /api/billboards/featured` and newest-active reads. | [PR-141](../prs/PR-141-billboard-showcase-api.md) |
| **V17** | `V17__create_saved_billboards.sql` | `saved_billboards`, `billboard_listings`, `addresses` | Creates `saved_billboards` with DB-generated identity PK, `uq_saved_billboard (user_id, listing_id)`, `ON DELETE CASCADE` FKs to `users` and `billboard_listings`, plus indexes `idx_saved_billboards_user_created`, `idx_saved_billboards_listing`, `idx_billboard_listings_status_price`, and `idx_addresses_city` for marketplace browse/filter queries. | — *(Browse & Shortlist)* |

---

## 2. Core Entity Relationships

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "has"
    users ||--o{ notifications : "receives"
    users ||--o| advertiser_profiles : "owns"
    users ||--o| owner_profiles : "owns"
    users ||--o| agency_profiles : "owns"
    users ||--o{ campaign_briefs : "posts"
    users ||--o{ billboard_listings : "lists"

    addresses ||--o{ advertiser_profiles : "office"
    addresses ||--o{ owner_profiles : "business"
    addresses ||--o{ agency_profiles : "headquarters"

    advertiser_profiles ||--o{ advertiser_industries : "tags"
    campaign_briefs ||--o{ campaign_brief_agency_prefs : "prefers"

    owner_profiles ||--o| owner_notification_preferences : "configures"
    billboard_listings ||--o{ billboard_media : "has assets"
    billboard_listings ||--o{ billboard_availability_blocks : "blocks"
    billboard_listings ||--o{ billboard_pricing_packages : "prices"

    agency_profiles ||--o{ agency_services : "offers"
    agency_profiles ||--o{ agency_industries : "serves"
    agency_profiles ||--o{ agency_expertise_tags : "tags"
```

---

## 3. Conventions & Guardrails

### Version Numbering
- Files follow `V<integer>__<snake_case_description>.sql` (double underscore `__`).
- **Never edit, reorder, or delete a merged migration.** Flyway validates checksums on startup; edits to an applied migration break existing databases.
- **Avoid version collisions on parallel branches:** always check `origin/master` and open PRs before claiming the next `V<n>` (for example, `V13`–`V14` are already taken by campaign brief migrations, so any upcoming advertiser media migration must pick `V15` or later).

### PostgreSQL + H2 Portability Rules
All migrations must run on both PostgreSQL (production) and H2 `MODE=PostgreSQL` (tests):
- Use `BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY` (not `SERIAL` / `BIGSERIAL`).
- Avoid PostgreSQL-only extensions (`CREATE EXTENSION`, `EXCLUDE USING gist`, `CREATE INDEX ... WHERE ...` partial indexes).
  - For single-active-row uniqueness (e.g., cover photo in `V9`), use a nullable boolean (`TRUE` or `NULL`) in a standard `UNIQUE INDEX`.
- Use ANSI `CASE ... WHEN ... THEN 1 ELSE 0 END = 1` or standard `CHECK` expressions where dialect differences appear.
- Prefer `SUBSTRING(str, 1, len)` over dialect-specific truncation helpers.

### Data Backfills & Nullability
- **Safe backfills:** Guard arithmetic against `NUMERIC(14, 2)` overflow (see `V11` and `V13`).
- **Idempotency where applicable:** Guard backfill `INSERT` statements with `NOT EXISTS` (see `V11`).
- **Draft-friendly columns:** When a table supports `DRAFT` rows (like `billboard_listings` or `campaign_briefs`), keep step-2/optional columns nullable at the DB level and enforce strictness in the application validation layer (`CampaignValidationGroups.Submit`, `BillboardListingService`).
- **LOV companion columns:** Enum-backed fields with an `OTHER` option use `<col> VARCHAR(60)` + `<col>_other VARCHAR(120)`. Clear `<col>_other` to `NULL` whenever `<col> <> 'OTHER'`.

### Rollback Strategy
Flyway Community is **forward-only** (no automatic undo migrations):
1. Do not revert or delete an applied migration from production.
2. Ship a **new fix-forward migration** (`V<n+1>__...`) to alter columns, repair data, or drop unused structures.
3. For destructive changes (drops/renames), use **expand-and-contract**: add new column → backfill → switch app reads/writes → drop legacy column in a later release.

---

## 4. Verification Checklist for New Migrations

1. Confirm the next version number against `origin/master` and open PRs.
2. Write portable SQL matching the rules above.
3. Update the corresponding JPA entity, DTOs, and repository tests.
4. Run repository/controller tests to verify Flyway validates and applies cleanly on H2:
   ```bash
   mvn -f backend/pom.xml -Dtest=*RepositoryTest test
   ```
5. Check Flyway log output confirms `Successfully validated <N> migrations` and expected schema version.
6. Append a row for `V<N>` to the ledger table in **Section 1** of this document.
