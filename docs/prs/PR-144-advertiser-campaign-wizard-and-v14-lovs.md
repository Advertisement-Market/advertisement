# Full-Stack Technical Document: Advertiser Campaign Brief Wizard, Overview Wiring & `V14` LOV Schema

- **PR Link / Ticket:** [PR #144](https://github.com/Advertisement-Market/advertisement/pull/144)
- **Branch:** `feat/advertiser-campaign-wizard` (branched from `master` @ `e6ab794`)
- **Author:** @vedant
- **Date:** 2026-12-22
- **Scope:** `backend/src/main/java/com/theadbasket/backend/advertiser`, `backend/src/main/java/com/theadbasket/backend/lov`, `backend/src/main/resources/db/migration/V14__campaign_brief_traffic_audience_lov.sql`, `frontend/src/features/advertiser`, `frontend/src/pages/NewCampaignBrief`, `frontend/src/pages/AdvertiserDashboard`, `docs/architecture/database-migrations.md`

---

## 1. Overview & Problem Statement

Before this PR:
1. Creating and editing campaign briefs lived inside a modal (`CampaignFormModal`) rather than a full-page wizard matching the Owner listing workflow.
2. The Advertiser Dashboard **Overview** tab rendered a hardcoded `CAMPAIGNS` mock array and static `'3'` KPI card instead of live backend data.
3. `campaign_briefs` stored audience, preferred area/traffic type, geographic targeting, and duration as unstructured free-text columns (`target_audience`, `target_location`, `duration`), preventing clean SQL matching against Owner `billboard_listings` (`traffic_type`, `audience_type`, `min_booking_days`, and `addresses.state` / `addresses.city`).
4. Agency preferences allowed contradictory combinations (e.g., selecting both `Open to All` and `Verified Agencies Only`), and budget inputs lacked live INR normalization feedback.
5. There was no living Flyway migration ledger in `docs/architecture/`.

### Key Objectives
- Introduce dedicated protected routes **`/advertisers/campaigns/new`** and **`/advertisers/campaigns/:id/edit`** built on the shared `RegisterProvider` / `RegisterShell` wizard.
- Wire the Advertiser Dashboard **Overview** tab (**Active Campaigns** KPI + list card) to live backend APIs (`getCampaignSummary` and `getCampaigns`).
- Add Flyway **`V14__campaign_brief_traffic_audience_lov.sql`** (portable across PostgreSQL & H2 `MODE=PostgreSQL`) adding:
  - `traffic_type`, `traffic_type_other`, `audience_type`, `audience_type_other` (reusing Owner's `TrafficType` and `AudienceType` LOV enums).
  - `duration_days INTEGER` (authoritative inclusive day count: `end_date - start_date + 1`).
  - `coverage_scope` (`CoverageScope` `LovType` enum: `CITY`, `STATE`, `PAN_INDIA`), `target_area_note`, and child tables `campaign_brief_target_states` / `campaign_brief_target_cities`.
- Improve wizard UX:
  - Rename campaign-side `Traffic Type` label to **Preferred Area Type** (same `TrafficType` enum codes for 1:1 Owner matching).
  - Auto-fill and lock **Project Duration** from Start/End dates.
  - State-filtered **City dropdown** + custom city chip picker.
  - Live **Normalized INR** + **per-day budget** preview and instant cross-unit validation (`max >= min`).
  - Mutually exclusive **`Open to All`** agency preference (enforced on both frontend and backend).
  - Accurate `*` required markers on all submit-required fields (while keeping **Save as Draft** title-only).
- Document all migrations (`V1`–`V14`) in [`docs/architecture/database-migrations.md`](../architecture/database-migrations.md).

---

## 2. Database Changes (`V14`)

File: `backend/src/main/resources/db/migration/V14__campaign_brief_traffic_audience_lov.sql`

- **New columns on `campaign_briefs` (all nullable for `DRAFT` briefs):**
  - `traffic_type VARCHAR(60)`, `traffic_type_other VARCHAR(120)`
  - `audience_type VARCHAR(60)`, `audience_type_other VARCHAR(120)`
  - `duration_days INTEGER` with `CHECK (duration_days IS NULL OR duration_days > 0)`
  - `coverage_scope VARCHAR(20)`, `target_area_note VARCHAR(300)`
- **New child collection tables (same pattern as `campaign_brief_agency_prefs`):**
  - `campaign_brief_target_states (brief_id, state_name VARCHAR(100))` — FK `ON DELETE CASCADE`, indexed on `brief_id`
  - `campaign_brief_target_cities (brief_id, city_name VARCHAR(100))` — FK `ON DELETE CASCADE`, indexed on `brief_id`
- **Indexes:**
  - `idx_campaign_briefs_traffic_audience (traffic_type, audience_type)`
  - `idx_campaign_briefs_coverage_scope (coverage_scope)`
  - `idx_campaign_brief_states_brief (brief_id)`
  - `idx_campaign_brief_cities_brief (brief_id)`
- **Backfills:**
  - Maps legacy `target_audience` presets to canonical `AudienceType` codes; preserves unrecognized values in `audience_type_other` with `audience_type = 'OTHER'`.
  - Computes `duration_days = CAST(end_date - start_date AS INTEGER) + 1` for rows with valid date ranges.
- **Backward Compatibility:** `target_audience`, `target_location`, and `duration` remain nullable and auto-populated with readable summaries so existing list search (`searchByUser`) and registration flows continue working unchanged.

---

## 3. Changed Files

### Backend (`backend/src/main/java/com/theadbasket/backend/`)
- `lov/CoverageScope.java` *(new)*: `LovType` enum (`CITY`, `STATE`, `PAN_INDIA`).
- `lov/LovService.java` & `lov/LovController.java`: Added `coverageScopes()` and `GET /api/lov/coverage-scopes`.
- `resources/messages.properties`: Added `lov.coverageScope.*` labels.
- `advertiser/CampaignBrief.java`: Mapped `trafficType`, `trafficTypeOther`, `audienceType`, `audienceTypeOther`, `durationDays`, `coverageScope`, `targetAreaNote`, `targetStates`, `targetCities`.
- `advertiser/dto/CampaignBriefUpsertRequest.java`: Added structured LOV, duration, and geographic targeting fields; relaxed `@NotBlank` on legacy `targetAudience` / `targetLocation`.
- `advertiser/dto/CampaignBriefResponse.java`: Exposed `trafficType`, `trafficTypeOther`, `audienceType`, `audienceTypeOther`, `durationDays`, `coverageScope`, `targetStates`, `targetCities`, `targetAreaNote`.
- `advertiser/dto/CampaignBriefSummaryResponse.java`: Exposed `durationDays`.
- `advertiser/CampaignBriefMapper.java`:
  - Parses & validates `TrafficType`, `AudienceType`, and `CoverageScope` (case-insensitive).
  - Requires `*_other` text when `OTHER` is chosen in strict mode; clears `*_other` otherwise.
  - Always computes `durationDays` server-side via `ChronoUnit.DAYS.between(start, end) + 1` and derives the `duration` label when omitted.
  - Enforces scope-specific location rules (`PAN_INDIA` clears both, `STATE` requires states and clears cities, `CITY` requires cities) and builds `targetLocation` summary.
  - Normalizes `open` agency preference to be mutually exclusive (`["open"]`).
- `advertiser/CampaignBriefService.java`: Passes the new LOV and location fields to `applyFields(...)`.

### Frontend (`frontend/src/`)
- `features/advertiser/advertiserApi.js`: Added `getCoverageScopes`.
- `features/advertiser/advertiserConstants.js`: Added `CAMPAIGN_STATUS_META`, status predicates, LOV-coded `TRAFFIC_TYPES` / `AUDIENCE_TYPES` + label maps, `COVERAGE_SCOPES`, `INDIAN_STATES`, `CITIES_BY_STATE`, and `getCitiesForStates`.
- `features/advertiser/campaignMappers.js` *(new)*: Draft vs. strict validation, exact `null` normalization for title-only drafts, `deriveCampaignDurationDays` / `deriveCampaignDuration`, `mapCampaignToFormData` (with legacy fallbacks), `mapFormDataToCampaignPayload`, `extractServerFieldErrors`, and canonical dirty-check serialization.
- `pages/NewCampaignBrief/steps.jsx` & `NewCampaignBrief.css` *(new)*: 2-step wizard (`CampaignStep1` Project Details, `CampaignStep2` Budget & Quotations) with `SelectWithOther` for **Preferred Area Type** & **Audience Type**, `CoverageScope` cards, `MultiSelectDropdown` for states, state-filtered **City dropdown** + custom chip picker, auto-filled locked duration, live INR + per-day preview, instant cross-unit budget validation, and mutually exclusive `Open to All` `toggle-pill`s.
- `pages/NewCampaignBrief/NewCampaignBrief.jsx` *(new)*: Edit-mode fetch with `AbortController` + retry, non-editable status guard (`ACTIVE`, `COMPLETED`, `CANCELLED`), `RegisterProvider` mounted after fetch, `beforeunload` + Cancel dirty guard, `SCHEDULED` re-review warning, `409 CAMPAIGN_VERSION_CONFLICT` confirmed **Reload Latest**, and `400` server `fieldErrors` step jump.
- `pages/AdvertiserDashboard/AdvertiserDashboard.jsx`: Wired Overview **Active Campaigns** KPI & list card to `getCampaignSummary` and `getCampaigns({ page: 0, size: 5, sort: 'updatedAt,desc' })`; removed mock `CAMPAIGNS`.
- `pages/AdvertiserDashboard/components/CampaignsPage.jsx`: Routed `+ New Campaign`, `+ Create Your First Campaign`, and Edit actions to the wizard; added status-gated inline row actions (`Edit`, `Cancel`, `Delete`).
- `pages/AdvertiserDashboard/components/CampaignDetailDrawer.jsx`: Displays **Preferred Area Type**, **Audience Type**, and structured location fields (scope, states, cities, area note).
- `features/register/RegisterShell.jsx`, `pages/OwnerRegister/widgets.jsx`, `lib/routes.js`, `router/AppRoutes.jsx`: Minor backward-compatible additions (`onCancel(e)`, `SelectWithOther` `id`/`onChange`, protected campaign wizard routes).

### Documentation
- `docs/architecture/database-migrations.md` *(new)* & `docs/README.md`: Living Flyway migration ledger (`V1`–`V14`), Mermaid ER diagram, PostgreSQL/H2 portability rules, and verification checklist.

---

## 4. Commit History (15 incremental commits)

1. `69f2a01` — `feat(advertiser): add campaign form mappers, status helpers, and validation`
2. `3f93b97` — `feat(advertiser): add reusable CampaignBriefSteps wizard components`
3. `df16de8` — `feat(advertiser): add NewCampaignBrief wizard page and routes`
4. `c501f16` — `feat(advertiser): route CampaignsPage create and edit actions to wizard`
5. `5d57589` — `fix(advertiser): track dirty baseline in state to satisfy react-hooks/refs`
6. `2bd0003` — `feat(advertiser): wire overview active campaigns card and KPI to backend`
7. `819b002` — `feat(db): add V14 migration for campaign brief traffic and audience LOV columns`
8. `2d3b34a` — `feat(advertiser): store and validate TrafficType and AudienceType LOVs on campaign briefs`
9. `58c60ec` — `feat(advertiser): split traffic and audience into Owner-style SelectWithOther using LOV codes`
10. `a209163` — `docs(architecture): add living Flyway database migrations reference (V1-V14)`
11. `0ea8e25` — `feat(advertiser): rename to Preferred Area Type and auto-fill locked duration`
12. `ad7a492` — `feat(advertiser): add duration_days and CoverageScope LOV targeting to V14 and backend`
13. `4e261a7` — `feat(advertiser): add structured coverage scope, state, and city picker`
14. `9e01a8a` — `feat(advertiser): enforce mutually exclusive Open to All agency preference`
15. `01d39b4` — `feat(advertiser): add live INR preview, toggle-pill fix, and required field markers`

---

## 5. Verification

- **Backend:**
  - `mvn -f backend/pom.xml -Dtest=CampaignBriefMapperTest,CampaignBriefServiceTest,CampaignBriefControllerTest,CampaignBriefRepositoryTest test` — **32 passed, 0 failed** (Flyway validated **14 migrations**).
  - `CampaignBriefMapperTest` after `open` mutual exclusivity update — **18 passed, 0 failed**.
- **Frontend:**
  - `campaignMappers.test.js` (**10/10**), `NewCampaignBrief.test.jsx` (**7/7**), `AdvertiserDashboard.campaigns.test.jsx` (**9/9**), `AdvertiserDashboard.overview.test.jsx` (**4/4**).
  - Full suite (pre-V14 baseline) passed **35 files / 462 tests**.
  - `npm --prefix frontend run lint` — **passed (0 errors, 0 warnings)**.
  - `npm --prefix frontend run build` — **passed**.

---

## 6. Rollout & Notes

- **Restart backend** after pulling so Flyway applies `V14` and the updated `CampaignBriefUpsertRequest` (which drops `@NotBlank` from legacy `targetAudience` / `targetLocation`).
- If a local dev DB previously applied an earlier draft of `V14`, repair/reset the local database so the final `V14` checksum matches cleanly.
- Follow-up (out of scope): delete unused `CampaignFormModal.jsx` and optionally convert Step 2's `BudgetUnit` / `AgencyPreference` allowlists to `LovType` enums.
