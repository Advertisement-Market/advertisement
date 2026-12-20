# Technical Document: Advertiser Campaign Brief Management

- **PR Link / Ticket:** Advertisement-Market/advertisement#137
- **Branch:** `feat/advertiser-campaign-briefs`
- **Author:** @vedant
- **Date:** 2026-12-20
- **Module / Package:**
  - `backend/src/main/resources/db/migration/V13__campaign_brief_lifecycle.sql`
  - `backend/src/main/java/com/theadbasket/backend/advertiser/`
  - `backend/src/main/java/com/theadbasket/backend/registration/AdvertiserRegistrationService.java`
  - `backend/src/main/java/com/theadbasket/backend/common/`
  - `frontend/src/features/advertiser/`
  - `frontend/src/lib/apiClient.js`
  - `frontend/src/pages/AdvertiserDashboard/`
  - `frontend/src/pages/AdvertiserRegister/steps.jsx`

---

## 1. Overview & Business Requirements

- **Goal:** Deliver end-to-end Campaign Brief Management in the Advertiser Dashboard (`/advertisers/dashboard?tab=campaigns`), backed by Flyway migration `V13__campaign_brief_lifecycle.sql`, ownership-scoped CRUD APIs under `/api/advertiser/campaigns`, optimistic locking, programmatic `Draft` / `Submit` validation groups, and a shared budget normalization mapper reused by registration.
- **User Impact:**
  - **Advertisers** see real campaign briefs (starting with the brief submitted at registration), filter by status, search by title/location (debounced), sort, paginate, save half-filled drafts, submit/edit briefs with full validation, cancel active/pending briefs, delete drafts, and view a live sidebar attention badge (`PENDING_REVIEW + ACTIVE`).
- **Key Decisions:**
  - **Summary vs. detail DTOs:** Paginated list responses return `CampaignBriefSummaryResponse` without `agencyPreferences` and omit `@EntityGraph` on the list query to prevent Hibernate in-memory pagination (`HHH000104`). Detail reads (`GET /{id}`) use `@EntityGraph(attributePaths = "agencyPreferences")`.
  - **Status transitions:** Editing a `SCHEDULED` brief resets status to `PENDING_REVIEW` so changes cannot bypass re-review. `submit: false` on update never demotes `PENDING_REVIEW` or `SCHEDULED` back to `DRAFT`. Transitions into `ACTIVE`, `SCHEDULED`, and `COMPLETED` remain reserved for future Admin/Ops workflows.
  - **Optimistic locking:** Added boxed `@Version Long version` on `CampaignBrief` and explicit version checks on `PUT` (including draft-to-draft updates). Mapped `OptimisticLockingFailureException` / `OptimisticLockException` to a distinct `409 CAMPAIGN_VERSION_CONFLICT` code (separate from `CONCURRENT_MODIFICATION`, which covers pessimistic DB locks). `cancel` and `deleteDraft` use last-writer-wins in this slice (tracked for follow-up under the Ops review epic).
  - **Draft validation:** `Draft` and `Submit` Bean Validation groups both extend `Default` so `@SanitizeText` and `@Size` always execute. `CampaignBriefService` validates programmatically via `Validator` based on target status, throwing `BadRequestException.forFieldErrors(VALIDATION_FAILED, ...)` to match `@Valid` JSON shape.
  - **Shared mapper:** `CampaignBriefMapper` is the sole writer of `budgetMinAmount` and `budgetMaxAmount`. `fromRegistration(...)` keeps legacy registration string compatibility while reusing `normalizeBudgetUnit` and `normalizeBudgetToInr`.

---

## 2. Backend Architecture & Component Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Controller as CampaignBriefController
    participant Service as CampaignBriefService
    participant Validator as Jakarta Validator
    participant Mapper as CampaignBriefMapper
    participant Repo as CampaignBriefRepository
    database DB as PostgreSQL

    Client->>Controller: GET /api/advertiser/campaigns?status=&q=&page=&size=&sort=
    Controller->>Service: listCampaigns(principal.id(), status, q, pageable)
    Service->>Repo: searchByUser(userId, status, escapedPattern, pageable)
    Repo->>DB: SELECT campaign_briefs (no collection fetch join)
    DB-->>Repo: Page<CampaignBrief>
    Service-->>Controller: CampaignPageResponse<CampaignBriefSummaryResponse>
    Controller-->>Client: 200 OK

    Client->>Controller: PUT /api/advertiser/campaigns/{id} (with version)
    Controller->>Service: updateCampaign(principal.id(), id, req)
    Service->>Validator: validate(req, Update.class)
    Service->>Repo: findByIdAndUserId(id, userId) [@EntityGraph]
    Service->>Service: check isEditable() -> 409 CAMPAIGN_NOT_EDITABLE
    Service->>Service: check version match -> 409 CAMPAIGN_VERSION_CONFLICT
    Service->>Service: nextStatus = status.afterEdit(req.shouldSubmit())
    Service->>Validator: validate(req, Draft or Submit)
    Service->>Mapper: applyFields(brief, req, strict)
    Service->>Repo: saveAndFlush(brief)
    Repo->>DB: UPDATE campaign_briefs, campaign_brief_agency_prefs
    Service-->>Controller: CampaignBriefResponse
    Controller-->>Client: 200 OK
```

---

## 3. API Specification & Contracts

All routes require `Authorization: Bearer <jwt>` with `ROLE_ADVERTISER` and enforce ownership via `findByIdAndUserId` (returning `404 CAMPAIGN_NOT_FOUND` on miss or IDOR).

| Method | Path | Purpose | Status Codes |
|---|---|---|---|
| `GET` | `/api/advertiser/campaigns` | Paginated summary list (`size` clamped `1..50`, allowlisted sort + `id` tiebreaker, `NULLS LAST` on `budgetMaxAmount`, escaped `%`/`_`/`\`) | `200`, `400`, `401`, `403` |
| `GET` | `/api/advertiser/campaigns/summary` | Returns `{ total, attentionCount, byStatus }` (`attentionCount = PENDING_REVIEW + ACTIVE`) | `200`, `401`, `403` |
| `GET` | `/api/advertiser/campaigns/{id}` | Detailed brief including `agencyPreferences` and `version` | `200`, `401`, `403`, `404` |
| `POST` | `/api/advertiser/campaigns` | Create `DRAFT` (`submit: false`) or `PENDING_REVIEW` (`submit: true`/omitted) | `201`, `400`, `401`, `403` |
| `PUT` | `/api/advertiser/campaigns/{id}` | Update owned editable brief (requires `version`) | `200`, `400`, `401`, `403`, `404`, `409` |
| `PATCH` | `/api/advertiser/campaigns/{id}/cancel` | Cancel `PENDING_REVIEW`, `SCHEDULED`, or `ACTIVE` brief (retained for audit) | `200`, `401`, `403`, `404`, `409` |
| `DELETE` | `/api/advertiser/campaigns/{id}` | Hard-delete `DRAFT` brief only | `204`, `401`, `403`, `404`, `409` |

---

## 4. Database Migration (`V13__campaign_brief_lifecycle.sql`)

- Separate `ALTER TABLE campaign_briefs ADD COLUMN ...` statements (H2 & PostgreSQL portable):
  - `status VARCHAR(20) NOT NULL DEFAULT 'PENDING_REVIEW'`
  - `updated_ts TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`
  - `budget_min_amount NUMERIC(14, 2)`
  - `budget_max_amount NUMERIC(14, 2)`
  - `version BIGINT NOT NULL DEFAULT 0`
- Relaxed `NOT NULL` on draft-optional columns: `description`, `target_audience`, `target_location`, `start_date`, `end_date`, `duration`. (`title` stays `NOT NULL`.)
- Overflow-safe INR backfill for `thousand`, `lakh`, and `crore` (unknown units and values exceeding `NUMERIC(14, 2)` = `999999999999.99` backfill to `NULL`).
- Index: `idx_campaign_briefs_user_status ON campaign_briefs (user_id, status)`.

> **Rebase Note:** If `V13__advertiser_media.sql` merges to `master` before this PR, rename `V13__campaign_brief_lifecycle.sql` to `V14__campaign_brief_lifecycle.sql`.

---

## 5. Frontend Changes

- **`frontend/src/features/advertiser/advertiserConstants.js`:** Extracted `DURATIONS`, `UNIT_OPTIONS`, `QUOTE_CARDS`, `AGENCY_PREFS`, `FLEX_OPTIONS`, `MAX_BUDGET_INR`, `normalizeBudgetInr`, and `formatBudgetRange` (displays `—` for null/legacy amounts). Reused by `AdvertiserRegister/steps.jsx`.
- **`frontend/src/features/advertiser/advertiserApi.js`:** Added `getCampaigns`, `getCampaignSummary`, `getCampaign`, `createCampaign`, `updateCampaign`, `cancelCampaign`, and `deleteCampaign`.
- **`frontend/src/lib/apiClient.js`:** Added messages for `CAMPAIGN_NOT_FOUND`, `CAMPAIGN_NOT_EDITABLE`, `CAMPAIGN_DELETE_NOT_ALLOWED`, `INVALID_CAMPAIGN_STATUS_TRANSITION`, and `CAMPAIGN_VERSION_CONFLICT`.
- **`frontend/src/pages/AdvertiserDashboard/components/`:**
  - `CampaignsPage.jsx`: debounced search (300 ms), status filter, sort selector, pagination, page-0 reset, `AbortController` + monotonic sequence guard for stale responses, loading/empty/error+Retry states, summary badge refresh.
  - `CampaignFormModal.jsx`: relaxed validation for `Save as Draft`, strict validation for submit/non-draft edits, `SCHEDULED` re-review warning, `version` round-trip + refresh on `409` without losing edits, focus trap, `Escape` close, focus return.
  - `CampaignDetailDrawer.jsx`: full brief view with contextual `Edit Brief`, `Submit Brief`, `Cancel Campaign`, and `Delete Draft` actions.
- **`AdvertiserDashboard.jsx` & `data.jsx`:** Replaced mock `Campaigns()` rows and hardcoded `badge: '3'` with live `attentionCount` badge plus tooltip/aria-label (`Pending review & live campaigns`).

---

## 6. Commit History

| Commit | Summary |
|---|---|
| `872d27b` | `feat(campaign): add lifecycle migration, status enum, versioned entity, repo, and error codes` |
| `7a0c4a5` | `feat(campaign): add CampaignBriefConstants and shared CampaignBriefMapper for registration` |
| `d28fdeb` | `feat(campaign): add CRUD APIs, validation groups, optimistic locking, and summary endpoint` |
| `771b799` | `test(campaign): add mapper, controller, migration tests and default optional flexibleBudget` |
| `af2ee0e` | `feat(frontend): extract campaign constants, budget helpers, and extend advertiserApi` |
| `0920c29` | `feat(advertiser-dashboard): replace mock Campaigns tab with real CRUD UI and live badge` |
| `2a37f96` | `test(advertiser-dashboard): add CampaignsPage tests and fix lint/formatting` |
| `c8e79f1` | `test(campaign): add repo, service, Postgres migration tests, and expand UI coverage` |

---

## 7. Verification & Test Coverage

- **Backend:** `mvn -o -f backend/pom.xml test -Dtest=CampaignBriefMapperTest,CampaignBriefServiceTest,CampaignBriefRepositoryTest,CampaignBriefControllerTest,CampaignBriefMigrationTest,V13MigrationPostgresTest,RegistrationFlowIntegrationTest`
  - **49 tests run, 0 failures, 0 errors, 1 skipped** (`V13MigrationPostgresTest` runs in CI with Docker against `postgres:16-alpine`).
- **Frontend tests:**
  - `AdvertiserDashboard.campaigns.test.jsx`: **6/6 passed** (API load, filter resets page to 0, title-only draft save, `SCHEDULED` warning + `409` refresh + retry with refreshed `version: 3`, stale-response race discard, `Escape` close + live summary update).
  - `AdvertiserDashboard.navigation.test.jsx` (**2/2 passed**) & `AdvertiserRegister` regression (**10/10 passed**).
- **Formatting, Lint & Build:**
  - `npm --prefix frontend run format:check` → passed (entire `src/` tree).
  - `npm --prefix frontend run lint` → **0 errors, 0 warnings**.
  - `npm --prefix frontend run build` → succeeded in 845 ms.
