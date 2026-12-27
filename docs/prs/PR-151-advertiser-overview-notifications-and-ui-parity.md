# Full-Stack Technical Document: Advertiser Dashboard Overview, Live Notifications, Phase 2 Gating & UI Parity

- **PR Link / Ticket:** [PR #151](https://github.com/Advertisement-Market/advertisement/pull/151) · Parent Epic: [#82](https://github.com/Advertisement-Market/advertisement/issues/82)
- **Branch:** `feat/advertiser-overview-notifications` (branched from `feat/advertiser-browse-shortlist` @ `2fc0929`)
- **Author:** @vedant
- **Date:** 2026-12-27
- **Scope:** `backend/src/main/java/com/theadbasket/backend/advertiser`, `backend/src/main/java/com/theadbasket/backend/registration`, `backend/src/main/java/com/theadbasket/backend/dev`, `backend/src/main/java/com/theadbasket/backend/owner/BillboardListingRepository.java`, `frontend/src/styles/dashboardTokens.css`, `frontend/src/features/notification`, `frontend/src/features/advertiser`, `frontend/src/pages/AdvertiserDashboard`, `frontend/src/pages/OwnerDashboard/OwnerDashboard.css`

---

## 1. Overview & Problem Statement

Before this PR:
1. The Advertiser Dashboard **Overview** tab rendered fabricated KPIs (`14` quotes, `2` tenders, `4.2Cr` reach), mock `QUOTES`, `Chart`, and static `ONBOARD_STEPS` referencing deferred tenders.
2. **Media Plan** pre-populated every new account with ₹8.6L/mo of hardcoded `MEDIA_PLAN_INIT` billboards and showed fake PDF/quote/share success toasts.
3. **Topbar notifications** read static `NOTIFICATIONS` from `data.jsx` instead of `/api/notifications`, `AdvertiserRegistrationService` emitted no welcome notification, and campaign brief submissions/cancellations/status changes emitted no notifications.
4. Deferred Phase 2 tabs (**Quotes & Proposals**, **My Tenders**, **Analytics & ROI**) displayed fabricated metrics and hardcoded `badge: '5'` on Quotes.
5. `AdvertiserDashboard.css` referenced undefined CSS tokens (`--surface`, `--border-mid`, `--canvas-warm`, `--surface-alt`) and lacked `.nd-dot.rose`, **My Campaigns** used a flat `Pending Review` pill instead of `OwnerDashboard`'s stepper, and non-Overview tabs duplicated their heading in the topbar.

### Key Objectives
- Emit `AFTER_COMMIT` + `REQUIRES_NEW` notifications (never rolling back or failing the caller) for:
  - New advertiser registration (`ONBOARDING`, `INDIGO`)
  - Campaign brief submission (`PENDING_REVIEW`, `INDIGO`), cancellation (`ROSE`), and `/dev/review` status transitions (`ACTIVE`, `SCHEDULED`, `COMPLETED`, `CANCELLED`, `DRAFT`)
- Add `GET /api/advertiser/dashboard/summary` aggregating profile completeness, campaign counts by status, active shortlist count, active marketplace inventory count, `ACTIVE`-first recent campaigns (top 3), and recent active saved billboards (top 3).
- Wire live Topbar notifications using backend `unreadCount`, refetch on open, and in-page `targetUrl` navigation.
- Persist `MediaPlan` in `localStorage` with a `loadedKey` guard (empty default, corrupt-JSON safe) and disable Phase 2 actions honestly.
- Gate `Quotes`, `Tenders`, and `Analytics` behind `<Phase2ComingSoon />` with `Soon` sidebar chips and remove `916` lines of obsolete mocks (**keeping `NOTIF_PREFS`** because `AdvertiserSettings.jsx` uses it).
- Extract shared dashboard CSS tokens + `.lsx-stepper` styles into `dashboardTokens.css`, add `CampaignStatusStepper` matching `OwnerDashboard`'s `ListingStatusStepper`, fix `OverviewPage`'s `.onboard-card` classes + KPI icons, and hide the duplicate topbar title on non-Overview tabs.

---

## 2. Database Changes

**None required.** All tables, columns, and indexes already exist in `V1`–`V17`.

---

## 3. Changed Files

### Backend (`backend/src/main/java/com/theadbasket/backend/`)
- `registration/AdvertiserRegisteredEvent.java` & `AdvertiserWelcomeNotificationListener.java` *(new)*: `AFTER_COMMIT` + `REQUIRES_NEW` welcome notification with `try/catch` + `ERROR` logging and 500-char title truncation.
- `registration/AdvertiserRegistrationService.java`: Publishes `AdvertiserRegisteredEvent` after saving profile/brief.
- `advertiser/CampaignStatusChangedEvent.java` & `CampaignNotificationListener.java` *(new)*: `AFTER_COMMIT` + `REQUIRES_NEW` notifications for `PENDING_REVIEW`, `ACTIVE`, `SCHEDULED`, `COMPLETED`, `CANCELLED`, and `DRAFT` with `try/catch` and 500-char truncation.
- `advertiser/CampaignBriefService.java` & `dev/DevReviewController.java`: Publish `CampaignStatusChangedEvent` on submit, cancel, and review transitions.
- `advertiser/CampaignBriefRepository.java`: Added `findRecentForOverview` (`ACTIVE` first, then `COALESCE(updatedAt, createdAt) DESC, id DESC`).
- `owner/BillboardListingRepository.java`: Added `countByStatus(BillboardStatus status)`.
- `advertiser/dto/AdvertiserDashboardSummaryResponse.java`, `AdvertiserDashboardService.java`, `AdvertiserDashboardController.java` *(new)*: `GET /api/advertiser/dashboard/summary` (strictly scoped to `ROLE_ADVERTISER`; degrades gracefully if `AdvertiserProfile` is absent).

### Frontend (`frontend/src/`)
- `styles/dashboardTokens.css` *(new)*: Shared surface/canvas/border/shadow tokens and `.lsx-stepper` styles imported by both `OwnerDashboard.css` and `AdvertiserDashboard.css`.
- `features/notification/formatTimeAgo.js` *(new)* & `notificationApi.js`: Shared time formatter and optional Axios `config` (`{ signal }`).
- `features/advertiser/advertiserApi.js`: Added `getDashboardSummary`.
- `pages/AdvertiserDashboard/components/OverviewPage.jsx` *(new)*: Live 4-KPI row (with colored `.sc-icon` boxes), `.onboard-card` dynamic 5-step checklist with persisted per-user dismissal, `ACTIVE`-first recent campaign briefs, recent shortlisted billboards (`+ Plan`), live Media Plan summary, and Phase 2 preview card.
- `pages/AdvertiserDashboard/components/CampaignStatusStepper.jsx` *(new)* & `CampaignsPage.jsx`: Owner-matching `Draft → Review → Active / Scheduled / Done / Cancelled` stepper and styled search input.
- `pages/AdvertiserDashboard/components/Phase2ComingSoon.jsx` *(new)*: Reusable coming-soon card for Quotes, Tenders, and Analytics.
- `pages/AdvertiserDashboard/components/BrowseShortlistPage.jsx`: Uses `.adv-filter-bar` and triggers `onShortlistChange` to refresh Sidebar badges & Overview counts.
- `pages/AdvertiserDashboard/AdvertiserDashboard.jsx`: Lifted `getDashboardSummary`, live Topbar notifications, `loadedKey`-guarded `localStorage` `MediaPlan`, Phase 2 tab gating, `Overview`-only topbar title, and live Sidebar badges + `Soon` chips.
- `pages/AdvertiserDashboard/data.jsx`: Removed `NOTIFICATIONS`, `ONBOARD_STEPS`, `QUOTES`, `MEDIA_PLAN_INIT`, `CHART_*`, and `badge: '5'` (kept `NOTIF_PREFS` for `AdvertiserSettings.jsx`).

---

## 4. Commit History (11 incremental commits)

1. `23d5a07` — `feat(registration): emit onboarding welcome notification after commit for advertisers`
2. `3e70f9f` — `feat(advertiser): add GET /api/advertiser/dashboard/summary API and tests`
3. `cefd401` — `style(advertiser): extract shared dashboard CSS tokens and align UI parity`
4. `fd19089` — `feat(advertiser): wire Topbar notifications to /api/notifications`
5. `e9ac1db` — `feat(advertiser): persist MediaPlan in localStorage with loadedKey guard`
6. `f84f718` — `feat(advertiser): add live OverviewPage and summary API client`
7. `83bad4c` — `feat(advertiser): lift summary fetch, gate Phase 2 tabs, remove mocks, and update tests`
8. `52a7ea1` — `fix(advertiser): use onboard-card classes and add KPI icons on OverviewPage`
9. `a25775d` — `feat(advertiser): match My Campaigns status stepper to Owner Listings`
10. `eef9b95` — `fix(advertiser): hide duplicate topbar title except on Overview tab`
11. `db5fe14` — `feat(advertiser): emit notifications on campaign submit, cancel, and status change`

---

## 5. Verification

- **Backend:**
  - `AdvertiserWelcomeNotificationIntegrationTest`: **3/3 passed** (including forced `NotificationService` failure path).
  - `AdvertiserDashboardServiceTest` & `AdvertiserDashboardControllerIntegrationTest`: **3/3 passed** (including cross-advertiser isolation & `ACTIVE`-first ranking).
  - `CampaignNotificationListenerTest`, `CampaignBriefServiceTest`, `DevReviewControllerTest`: **11/11 passed**.
  - Full backend suite: **676 tests: 675 passed, 10 skipped, 1 unrelated failure** (`OwnerMediaSyncIntegrationTest.orphanSweep_deletesOrphanedDirectoriesAndPreservesLiveListing:1210` — `expected: 2, but was: 3`).
- **Frontend:**
  - `AdvertiserDashboard.overview.test.jsx` (**5/5**), `AdvertiserDashboard.browse.test.jsx` (**4/4**), `AdvertiserDashboard.campaigns.test.jsx` (**9/9**): **18/18 passed**.
  - `npm --prefix frontend run lint`: **0 errors, 0 warnings**.
  - `npm --prefix frontend run build`: **succeeded**.

---

## 6. Rollout & Notes

- **Restart backend** after pulling so `AdvertiserWelcomeNotificationListener`, `CampaignNotificationListener`, and `GET /api/advertiser/dashboard/summary` are active.
- **Note on Overview Recent Campaign Briefs:** Ranked `ACTIVE` first, then `COALESCE(updatedAt, createdAt) DESC, id DESC` (top 3), so an older active campaign is never displaced by newer drafts.
- **Note on `NOTIF_PREFS`:** Intentionally kept in `data.jsx` because `AdvertiserSettings.jsx` still renders from it.
