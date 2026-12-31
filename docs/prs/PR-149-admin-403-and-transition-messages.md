# Backend Technical Document: 403 for Role Failures and Readable Listing Transition Errors

- **PR Link / Ticket:** Advertisement-Market/advertisement#149
- **Related:** Advertisement-Market/advertisement#96 (both issues were found during end-to-end testing of the HomePage showcase and recorded on that issue)
- **Branch:** `fix/admin-403-and-transition-messages`
- **Date:** 2026-12-27
- **Module / Package:**
  - `backend/src/main/java/com/theadbasket/backend/security` (`RestAccessDeniedHandler` new, `SecurityErrorResponseWriter` new, `RestAuthenticationEntryPoint`)
  - `backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java`
  - `backend/src/main/java/com/theadbasket/backend/common/error/ErrorCode.java`, `backend/src/main/resources/messages.properties`
  - `backend/src/main/java/com/theadbasket/backend/owner/OwnerListingService.java`
  - Tests: `security/RoleAccessHttpIntegrationTest` (new), `owner/ListingStatusTransitionMessageIntegrationTest` (new)

---

## 1. Overview & Business Requirements

- **Goal:** Fix two error-response bugs found while testing the HomePage showcase against a running backend.
  1. **Wrong status for role failures.** A signed-in user without the route's role (for example an owner calling `/api/admin/**`, or a `MEMBER` calling `/api/owner/**`) received `401 AUTHENTICATION_REQUIRED` with `"path":"/error"`. The correct response is `403`.
  2. **Garbled transition messages.** Invalid listing status changes returned text such as "Cannot transition listing from Only ACTIVE listings can be featured. Current status: SUSPENDED to {1}."
- **User Impact:**
  - **API clients and the frontend:** a role failure no longer looks like an expired session. The frontend's `401 → refresh → retry` interceptor used to spend a token refresh on every wrong-role call and then fail anyway; a `403` is now returned immediately.
  - **Admins and owners:** listing status errors are readable.
- **Functional Requirements:**
  - Role failures return `403` with `errorCode: ACCESS_DENIED` and the real request path.
  - Missing or invalid tokens still return `401 AUTHENTICATION_REQUIRED`.
  - Status-transition errors keep `errorCode: INVALID_STATUS_TRANSITION` and read "Cannot transition listing from {current} to {target}."

---

## 2. Technical Architecture & Component Flow

### 2.1 Root cause of the 401

Role rules are enforced in the security filter chain (`.requestMatchers("/api/admin/**").hasRole("ADMIN")` and the other namespaces). No `AccessDeniedHandler` was configured, so Spring Security's default handler called `response.sendError(403)`. The servlet container then re-dispatched the request to `/error`. That error dispatch passes through the security chain again, but the JWT filter does not run on error dispatches, so the request is anonymous and `/error` is not public. `RestAuthenticationEntryPoint` answered with `401` for path `/error`.

MockMvc does not perform the container's error dispatch, which is why the existing integration tests (for example `BillboardShowcaseIntegrationTest`, which expects `403` for an owner) passed while the real server returned `401`.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Owner (valid JWT)
    participant Chain as Security filter chain
    participant Handler as RestAccessDeniedHandler

    Client->>Chain: PATCH /api/admin/listings/1/featured
    Chain->>Chain: hasRole("ADMIN") fails
    Chain->>Handler: handle(AccessDeniedException)
    Handler-->>Client: 403 ACCESS_DENIED (written directly, no sendError)
```

### 2.2 Fix

- **`RestAccessDeniedHandler`** (new, registered in `SecurityConfig.exceptionHandling`) writes the `403` JSON body directly, so no error dispatch happens. It logs the method and path only, never the user or token.
- **`SecurityErrorResponseWriter`** (new) holds the JSON writer previously private to `RestAuthenticationEntryPoint`. Both the `401` entry point and the `403` handler use it, so the two bodies share the `ApiError` shape. The `401` body is unchanged.
- **`ErrorCode.ACCESS_DENIED`** with message key `error.auth.accessDenied` = "You do not have permission to access this resource."

### 2.3 Transition messages

`error.listing.invalidTransition` is "Cannot transition listing from {0} to {1}.", but all six guards in `OwnerListingService` passed one full sentence as `{0}` and nothing for `{1}`. Each guard now passes the current and target status:

| Operation | Allowed from | Message when rejected |
| :--- | :--- | :--- |
| Owner submit | `DRAFT`, `REJECTED` (resubmitting `ACTIVE` / `PENDING_APPROVAL` is an idempotent no-op) | "Cannot transition listing from SUSPENDED to PENDING_APPROVAL." (target is `ACTIVE` when moderation is disabled) |
| Admin approve | `PENDING_APPROVAL` | "Cannot transition listing from DRAFT to ACTIVE." |
| Admin reject | `PENDING_APPROVAL` | "Cannot transition listing from ACTIVE to REJECTED." |
| Admin suspend | `ACTIVE`, `PENDING_APPROVAL` | "Cannot transition listing from DRAFT to SUSPENDED." |
| Admin unsuspend | `SUSPENDED` | "Cannot transition listing from ACTIVE to DRAFT." |
| Admin feature | `ACTIVE` | "Cannot transition listing from DRAFT to FEATURED." |

The `errorCode` stays `INVALID_STATUS_TRANSITION`, matching the #96 contract and the existing test assertions.

A scan of every `ErrorCode` whose message has placeholders found no other misuse: the `INVALID_FILE`, `FILE_TOO_LARGE` and `UNSUPPORTED_MEDIA_TYPE` templates are a bare `{0}` and are meant to receive a full sentence, and `ALREADY_REGISTERED` already passes the role name.

---

## 3. API Specification & Contracts

### Role failure on any role-scoped namespace (`/api/admin/**`, `/api/owner/**`, `/api/advertiser/**`, `/api/agency/**`)

- **Before:** `401` with `"errorCode":"AUTHENTICATION_REQUIRED"` and `"path":"/error"`.
- **After:** `403 Forbidden`:
  ```json
  {
    "timestamp": "2026-12-27T08:30:00Z",
    "status": 403,
    "error": "Forbidden",
    "errorCode": "ACCESS_DENIED",
    "message": "You do not have permission to access this resource.",
    "path": "/api/admin/listings/1/featured"
  }
  ```
- **Unchanged:** a missing, expired or invalid token still returns `401 AUTHENTICATION_REQUIRED` with the real request path (the entry point was already called directly for anonymous requests).

### Invalid status transition (`400 Bad Request`)

  ```json
  {
    "status": 400,
    "errorCode": "INVALID_STATUS_TRANSITION",
    "message": "Cannot transition listing from SUSPENDED to FEATURED."
  }
  ```

---

## 4. Database & Storage Changes

- **Flyway Migration Script:** none.
- **Tables Modified / Created:** none.
- **Backward Compatibility:** response bodies only. Clients that treated a role failure's `401` as "session expired" now receive `403`. In this repo the frontend refreshes only on `401`, and every role change (onboarding and each role registration) already applies the fresh tokens returned by the API, so no frontend change is needed.

---

## 5. Verification & Testing Evidence

| Check | Result |
| :--- | :--- |
| `RoleAccessHttpIntegrationTest` (new, embedded server on a random port, JDK `HttpClient`) | 4 / 4 pass: owner on an admin endpoint and member on an owner endpoint return `403 ACCESS_DENIED` with the real path; anonymous returns `401`; an admin passes the role check (`404` for an unknown listing) |
| Same test with the handler removed from `SecurityConfig` | Fails as expected: "expected: 403 but was: 401" for both role cases, which reproduces the bug |
| `ListingStatusTransitionMessageIntegrationTest` (new) | 6 / 6 pass for submit, approve, reject, suspend, unsuspend and feature |
| Same test against the previous `OwnerListingService` | 6 / 6 fail with the malformed "... to {1}." messages |
| `BillboardShowcaseIntegrationTest` | Passes unchanged |
| Full backend suite (`mvn test`) | Passes, 0 failures and 0 errors |

---

## 6. Notes for maintainers

- Status-code checks for the security layer need a real server. MockMvc skips the container error dispatch, so it reports the handler's intended status even when a real client would see something else. Use `RoleAccessHttpIntegrationTest` as the pattern.
- `OwnerMediaSyncIntegrationTest.orphanSweep...` counts every stale orphan folder in `backend/uploads`. Media uploaded from a local dev backend can make it fail locally ("expected: 2 but was: 6"); clear `backend/uploads` before running the suite. CI starts from a clean checkout and is not affected.
