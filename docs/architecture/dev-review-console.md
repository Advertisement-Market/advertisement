# Temporary Dev Review Console (`/dev/review`)

> **Status:** Temporary developer tooling (until the real Admin Panel ships).  
> **Safety:** Double-gated on the backend and stripped from production frontend bundles.

---

## 1. Purpose

The marketplace currently has no Admin Panel to moderate newly submitted **Owner billboard listings** or **Advertiser campaign briefs**. Because public marketplace APIs (`/api/billboards/**`) and advertiser shortlist APIs (`/api/advertiser/saved-billboards/**`) strictly expose only `ACTIVE` listings, developers need a fast, safe way to approve, reject, suspend, feature, or reset records during local testing.

---

## 2. Safety & Gating Architecture

| Layer | Guard | Effect |
| :--- | :--- | :--- |
| **Backend Spring Profile** | `@Profile("dev")` | `DevReviewController` bean is never registered in `staging` or `prod`. |
| **Backend Property Opt-In** | `@ConditionalOnProperty(name = "app.dev-review.enabled", havingValue = "true", matchIfMissing = false)` | Defaults to **`false`** even in `application-dev.yml` (`${DEV_REVIEW_ENABLED:false}`), so running the `dev` profile alone does **not** expose `/api/dev/review/**`. |
| **Backend Auth** | Default `anyRequest().authenticated()` in `SecurityConfig` | `SecurityConfig.java` is untouched; requests still require a valid JWT (any signed-in Owner or Advertiser in local dev). |
| **Frontend Build Guard** | `import.meta.env.DEV \|\| import.meta.env.VITE_DEV_REVIEW_ENABLED === 'true'` | Route `/dev/review` is lazy-loaded automatically in Vite dev mode, enabled in deployed dev builds when `VITE_DEV_REVIEW_ENABLED=true`, and stripped from default production builds (`frontend/dist/`). |
| **Navigation** | No links in navbar/sidebar | Accessible only by navigating directly to `/dev/review`. |

---

## 3. How to Run Locally

### PowerShell (Windows)
```powershell
cd backend
$env:DEV_REVIEW_ENABLED="true"; mvn spring-boot:run "-Dspring-boot.run.profiles=dev"
```

> **Note:** Quotes around `"-Dspring-boot.run.profiles=dev"` are required in Windows PowerShell 5.1 so the dotted property name is not split into a separate Maven lifecycle phase.

### macOS / Linux (Bash/Zsh)
```bash
cd backend
DEV_REVIEW_ENABLED=true mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

### Deployed Dev / Testing Environment
Set these environment variables on your internal testing host:
- **Backend:** `SPRING_PROFILES_ACTIVE=dev` and `DEV_REVIEW_ENABLED=true`
- **Frontend (build time):** `VITE_DEV_REVIEW_ENABLED=true`

Then open `https://<your-dev-host>/dev/review` while signed in.

### Frontend (Local)
1. Start the frontend normally (`npm run dev` inside `frontend/`).
2. Sign in to the app as any user (Owner or Advertiser).
3. Navigate directly to:
   ```text
   http://localhost:5173/dev/review
   ```

---

## 4. API Reference (`/api/dev/review`)

Controller: [`DevReviewController.java`](../../backend/src/main/java/com/theadbasket/backend/dev/DevReviewController.java)

| Method & Path | Query / Body | Behavior & Guards |
| :--- | :--- | :--- |
| `GET /api/dev/review/billboards` | `?status=` *(optional `BillboardStatus`)* | Lists all billboard listings (`id`, `name`, `city`, `status`, `featured`, `rejectionReason`, `suspensionReason`, `createdAt`) newest first. |
| `PATCH /api/dev/review/billboards/{id}` | `{ status?, reason?, featured? }` | Applies `status` **before** `featured`. Validates domain rules below. Logs changes at `WARN` with `[DEV-REVIEW]`. |
| `GET /api/dev/review/campaigns` | `?status=` *(optional `CampaignStatus`)* | Lists all advertiser campaign briefs (`id`, `title`, `status`, `createdAt`) newest first. |
| `PATCH /api/dev/review/campaigns/{id}` | `{ status }` | Updates campaign brief status and `updatedAt`. Logs changes at `WARN` with `[DEV-REVIEW]`. |

### Billboard Transition Rules
- **`status → ACTIVE`:**
  - Requires non-null `startPrice` and `address` (`400 VALIDATION_FAILED` otherwise).
  - Requires at least `2` `DAY_PHOTO`s (`400 MINIMUM_DAY_PHOTOS_REQUIRED`, matching `OwnerListingService.submitListing`).
  - Clears both `rejectionReason` and `suspensionReason`.
- **`status → DRAFT`:** Clears both `rejectionReason` and `suspensionReason` (and `BillboardListing.setStatus` automatically clears `featured`).
- **`status → REJECTED`:** Requires non-blank `reason` (`400 VALIDATION_FAILED`); sets `rejectionReason` and clears `suspensionReason` (and `featured`).
- **`status → SUSPENDED`:** Requires non-blank `reason` (`400 VALIDATION_FAILED`); sets `suspensionReason` and clears `rejectionReason` (and `featured`).
- **`featured: true`:** Allowed **only** when the listing's resulting status (after applying `req.status`) is `ACTIVE` (`400 VALIDATION_FAILED` otherwise).

---

## 5. Files Added / Modified

- **Backend:**
  - `backend/src/main/java/com/theadbasket/backend/dev/DevReviewController.java`
  - `backend/src/test/java/com/theadbasket/backend/dev/DevReviewControllerTest.java`
  - `backend/src/main/resources/application-dev.yml` (`app.dev-review.enabled: ${DEV_REVIEW_ENABLED:false}`)
- **Frontend:**
  - `frontend/src/features/dev/devReviewApi.js`
  - `frontend/src/pages/DevReview/DevReviewPage.jsx`
  - `frontend/src/router/AppRoutes.jsx` (lazy-loaded route gated by `import.meta.env.DEV`)

---

## 6. Verification

- **Unit Tests:** `DevReviewControllerTest` verifies:
  - `@Profile("dev")` and `@ConditionalOnProperty(name = "app.dev-review.enabled", havingValue = "true", matchIfMissing = false)` annotations.
  - Blank/null reason rejection for `REJECTED` and `SUSPENDED`.
  - `>= 2` day-photo requirement, reason clearing on `ACTIVE`, and `featured: true` rejection when suspending in the same `PATCH`.
  - Campaign status updates.
- **Production Bundle Check:** After `npm --prefix frontend run build`, searching `frontend/dist/` for `api/dev/review` must return **zero** matches.

---

## 7. Removal Checklist (When Real Admin Panel Ships)

1. Delete `backend/src/main/java/com/theadbasket/backend/dev/DevReviewController.java`.
2. Delete `backend/src/test/java/com/theadbasket/backend/dev/DevReviewControllerTest.java`.
3. Delete `frontend/src/features/dev/devReviewApi.js`.
4. Delete `frontend/src/pages/DevReview/DevReviewPage.jsx`.
5. Remove the `app.dev-review` block from `backend/src/main/resources/application-dev.yml`.
6. Remove the `DevReviewPage` lazy import and `/dev/review` `<Route>` from `frontend/src/router/AppRoutes.jsx`.
7. Delete this document (`docs/architecture/dev-review-console.md`) and its row in `docs/README.md`.
