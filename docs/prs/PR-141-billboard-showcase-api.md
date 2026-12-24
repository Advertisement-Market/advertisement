# Backend Technical Document: Public Billboard Showcase API & Admin Featured Curation

- **PR Link / Ticket:** Advertisement-Market/advertisement#141
- **Part of:** Advertisement-Market/advertisement#96 (parent epic Advertisement-Market/advertisement#95)
- **Author:** @AshuLaley
- **Date:** 2026-12-21
- **Module / Package:**
  - `backend/src/main/java/com/theadbasket/backend/billboard` (new: controller, service, `dto/PublicShowcaseBillboardDto`)
  - `backend/src/main/java/com/theadbasket/backend/owner` (entity flag, repository query, admin endpoint, `AdminFeaturedRequest`)
  - `backend/src/main/java/com/theadbasket/backend/availability` (batch availability query)
  - `backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java`
  - `backend/src/main/resources/db/migration/V16__billboard_showcase_featured.sql`

---

## 1. Overview & Business Requirements

- **Goal:** Provide the backend for the HomePage "Featured This Week" section (issue #96). It serves real ACTIVE billboard listings to anonymous visitors through a public, read-only API, and lets admins curate which listings are featured.
- **User Impact:**
  - **Visitors / Advertisers:** the HomePage can show real inventory, with cover photos and today's availability, instead of hardcoded placeholder cards.
  - **Billboard Owners:** approved listings become discoverable on the HomePage. No private data (contact details, street address, legal documents, moderation notes) is exposed.
  - **Admins:** can promote ACTIVE listings to the top of the showcase.
- **Functional Requirements fulfilled:**
  1. Public endpoint returns only `ACTIVE` listings, featured first, with remaining slots filled by the newest.
  2. Strict redaction through a dedicated public DTO.
  3. `availableToday` evaluated in IST against availability blocks, without N+1 queries.
  4. Admin curation restricted to ACTIVE listings. The flag is cleared automatically when a listing leaves ACTIVE.
- **Out of scope:** the frontend wiring of `Featured.jsx`, which ships in a follow-up PR under #96 and consumes this endpoint.

---

## 2. Technical Architecture & Component Flow

- **High-Level Flow:** `BillboardShowcaseController` → `BillboardShowcaseService` → one paged listing query (address fetch-joined; media and pricing packages loaded through their existing `@BatchSize(25)`) → one batched availability query for all returned ids → mapped to `PublicShowcaseBillboardDto`.
- **Architectural Diagram (Mermaid):**
  ```mermaid
  sequenceDiagram
      autonumber
      actor Visitor
      participant C as BillboardShowcaseController
      participant S as BillboardShowcaseService
      participant L as BillboardListingRepository
      participant A as BillboardAvailabilityBlockRepository
      database DB as PostgreSQL

      Visitor->>C: GET /api/billboards/featured?limit=4
      C->>S: getFeaturedListings(limit)
      S->>L: findShowcaseByStatus(ACTIVE, page(0, clamp(limit)))
      L->>DB: SELECT … ORDER BY is_featured DESC, created_ts DESC LIMIT n
      S->>A: findUnavailableListingIdsOnDate(ids, todayIST, now)
      A->>DB: SELECT DISTINCT billboard_id … (single query)
      S-->>C: List<PublicShowcaseBillboardDto>
      C-->>Visitor: 200 + Cache-Control: public, max-age=30, stale-while-revalidate=60
  ```

---

## 3. API Specification & Contracts

### Endpoint 1: `GET /api/billboards/featured`
- **Description:** Up to `limit` ACTIVE listings for the HomePage showcase, admin-featured first, then newest (ties broken by id).
- **Authentication / Roles:** `PermitAll` (anonymous GET permitted on `/api/billboards/**`).
- **Query Parameters:** `limit` (optional integer, default `4`, clamped to `1..12`).
- **Response `200 OK`:**
  ```json
  [
    {
      "id": 14,
      "name": "Bandra-Kurla Complex LED",
      "city": "Mumbai",
      "state": "Maharashtra",
      "landmark": "Near Jio World Drive",
      "type": "LED_DIGITAL",
      "typeOther": null,
      "trafficType": "COMMERCIAL_ZONE",
      "trafficTypeOther": null,
      "widthFt": 40.00,
      "heightFt": 25.00,
      "footfall": "1,20,000/day",
      "startPrice": 580000.00,
      "minBookingValue": 1,
      "minBookingUnit": "MONTHS",
      "minBookingDays": 30,
      "coverPhotoUrl": "/api/media/billboards/14/a1b2c3.jpg",
      "pricingPackages": [
        { "id": 21, "durationValue": 1, "durationUnit": "MONTHS", "durationDays": 30,
          "rate": 580000.00, "note": "Base minimum duration", "isBase": true }
      ],
      "availableToday": true,
      "featured": true,
      "createdAt": "2026-12-01T09:15:00Z"
    }
  ]
  ```
- **Redaction guarantees:** never returns the owner or user id, owner contact details, `addressLine1`, `addressLine2`, `pincode`, `status`, `rejectionReason`, `suspensionReason`, or any media list. Only one cover URL is returned. Cover selection is the owner-marked cover photo, else the first `DAY_PHOTO`. Only public gallery photos are candidates, so `OWNERSHIP_DOC`, `APPROVAL_DOC` and `VIDEO` can never be used.
- **Error Codes:** `400 VALIDATION_FAILED` for a non-numeric `limit`. An empty database returns `200 []`, never placeholder data.

### Endpoint 2: `PATCH /api/admin/listings/{id}/featured`
- **Description:** Promote or demote a listing on the HomePage showcase.
- **Authentication / Roles:** `ADMIN` (`@PreAuthorize("hasRole('ADMIN')")` on `AdminListingController`).
- **Request Body:**
  ```json
  { "featured": true }
  ```
- **Response `200 OK`:** the updated `BillboardListingDto`, which now includes `"featured": true|false`.
- **Error Codes:**
  - `400 INVALID_STATUS_TRANSITION`: featuring a listing that is not ACTIVE.
  - `400 VALIDATION_FAILED`: missing `featured` field, so an empty body is never treated as "unfeature".
  - `404 BILLBOARD_NOT_FOUND`: unknown id.
  - `401` (anonymous) / `403` (non-admin).

---

## 4. Database & Storage Changes

- **Flyway Migration Script:** `V16__billboard_showcase_featured.sql`
  - Originally authored as `V14`; renumbered to `V16` after `V14__campaign_brief_traffic_audience_lov.sql` (#144) and `V15__advertiser_media.sql` (#145) merged to `master`, because duplicate versions stop Flyway at startup. The script content is unchanged, and the migration is recorded in the [migration ledger](../architecture/database-migrations.md).
- **Tables Modified / Created:** `billboard_listings` gains `is_featured BOOLEAN NOT NULL DEFAULT FALSE`.
- **Index Additions & Query Impact:**
  - `idx_billboard_listings_status_featured (status, is_featured, created_ts DESC)` serves the showcase query (`WHERE status = 'ACTIVE' ORDER BY is_featured DESC, created_ts DESC`).
  - `idx_billboard_listings_status_created (status, created_ts DESC)` serves "newest ACTIVE" queries, such as the upcoming HomePage activity ticker (#97).
  - Both use `CREATE INDEX IF NOT EXISTS`. The `idx_addresses_city` index from the issue's draft is intentionally not added here: this endpoint does not filter by city, and the city search in #85 / #98 owns it.
- **Backward Compatibility:** additive column with a `FALSE` default, so existing rows are valid and no data migration is needed. Hibernate `ddl-auto: validate` passes against the new schema.

---

## 5. Security & Validation

- **Input Validation:** `limit` is clamped to `1..12` in the service, so a public caller cannot request an unbounded page. `AdminFeaturedRequest.featured` is `@NotNull`.
- **Access Control:** `SecurityConfig.PUBLIC_GET_PATHS` adds `/api/billboards/**` for **GET only**; other methods on that path still require authentication (verified: `POST` → `401`). The admin endpoint inherits the controller-level `hasRole('ADMIN')`.
- **Data Protection:** the dedicated `PublicShowcaseBillboardDto` reuses nothing from `BillboardListingDto`, so a future field added to the owner DTO cannot leak publicly by accident. Logs record counts, listing ids and flag values only, with no PII.

---

## 6. Performance, Reliability & Failure Modes

- **Caching Strategy:** `Cache-Control: public, max-age=30, stale-while-revalidate=60`. The showcase changes only when listings are approved, suspended or curated, so a 30-second staleness window is acceptable.
- **Query Count:** at most one listing page query, the batched media and pricing-package loads (`@BatchSize`), and one availability query, regardless of `limit`. The availability query is skipped when the page is empty.
- **Transactions & Concurrency:** the read path is `@Transactional(readOnly = true)`. `setFeatured` is a single-row update in its own transaction.
- **Invariant:** `BillboardListing.setStatus` clears `featured` whenever a listing leaves ACTIVE (suspension, re-review after a media change, and so on). Every status transition path is covered without each call site having to remember it. Re-approval does **not** silently re-feature a listing; an admin re-features it explicitly.
- **Time zone:** "today" is the current date in IST (`DateTimeConfig.IST_ZONE`), the same zone the availability calendar uses.

---

## 7. Verification & Testing Evidence

- **Automated Tests Added:**
  - `BillboardShowcaseServiceTest` (15, Mockito): limit clamping across 7 boundary cases; no availability query for an empty page; one batched availability call using the IST date, with a fixed clock where 20:00 UTC is already the next day in IST; public field mapping; cover selection (marked cover, else first daylight photo, never a legal document or video, null when none); the leaving-ACTIVE invariant.
  - `BillboardShowcaseIntegrationTest` (13, Spring Boot + MockMvc on the real Flyway schema): anonymous access and `Cache-Control`; ACTIVE-only, featured-first ordering; `availableToday` with a confirmed booking vs an expired hold; cover is the daylight photo even when a legal document is flagged as cover; JSON redaction of street, PIN code, owner email and phone, moderation fields, media list and `/raw` URLs; `limit=1` and `limit=abc → 400`; empty database returns `[]`; admin feature and unfeature; non-ACTIVE → `400`; `{}` → `400`; unknown id → `404`; anonymous `401` and owner `403`; suspending a featured listing clears the flag and removes it from the showcase.
  - Full backend suite (`mvn test`): **623 run, 0 failures, 0 errors** (10 skipped are existing PostgreSQL-only ITs).
- **Manual Verification (cURL, dev profile):**
  | Request | Result |
  | :--- | :--- |
  | `curl -i http://localhost:8080/api/billboards/featured` (anonymous, fresh DB) | `200`, `Cache-Control: public, max-age=30, stale-while-revalidate=60`, body `[]` |
  | `curl "http://localhost:8080/api/billboards/featured?limit=abc"` | `400` |
  | `curl -X PATCH -d '{"featured":true}' http://localhost:8080/api/admin/listings/1/featured` (no token) | `401` |
  | `curl -X POST http://localhost:8080/api/billboards/featured` (no token) | `401` (only GET is public) |
- **Log Output Evidence:** Flyway on startup reports `Migrating schema "public" to version "14 - billboard showcase featured"`, then `Successfully applied 14 migrations … now at version v14`.
