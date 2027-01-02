# Backend Technical Document: Billboard Listing Creation, Editing and Pricing

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Package | [com.theadbasket.backend.owner](../../backend/src/main/java/com/theadbasket/backend/owner) |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Billboard Listing Creation, Editing and Pricing](../functional/billboard-listing-and-pricing.md) |
| Linked Frontend Technical Doc | [Billboard Listing Creation, Editing and Pricing](../frontend/billboard-listing-frontend.md) |
| Related ADRs / PRs | [#32](../prs/PR-32-full-page-owner-billboard-listing-wizard.md) · [#37](../prs/PR-37-unify-billboard-listing-form-and-edit-flow.md) · [#66](../prs/PR-66-billboard-pricing-packages-persistence.md) · [#117](../prs/PR-117-dimension-range-validation-and-owner-dashboard-overview-cleanup.md) |

## 2. Purpose & Ownership Boundaries

The owner listing API creates inventory in DRAFT and updates the owned site and its rate card. The service stores initial blocked ranges during creation. [File changes](billboard-media-backend.md) and [review submission](listing-moderation-backend.md) have separate transaction boundaries.

## 3. Architecture & Component Interaction

```mermaid
flowchart TD
    A["OwnerListingController"] --> B{"Operation"}
    B -->|Create| C["Check count and load user"]
    B -->|Edit| D["Lock owned listing and reject suspension"]
    C --> E["Resolve codes and validate booking terms"]
    D --> E
    E --> F{"Packages supplied?"}
    F -->|Yes| G["Validate tiers and merge on edit"]
    F -->|Omitted on create| H["Build one base offer"]
    F -->|Omitted on edit| I["Keep current offers"]
    G --> J["Save and map listing DTO"]
    H --> J
    I --> J
```

## 4. Key Classes & Responsibilities

| Class / Interface | Layer | Responsibility | Notes / Key Methods |
| --- | --- | --- | --- |
| [OwnerListingController](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerListingController.java) | MVC | Validate bodies and supply principal ID | GET, POST, PATCH |
| [OwnerListingService](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerListingService.java) | Service | Check ownership, parse selected codes, update address and booking | `createListing`, `updateListing` |
| [PricingPackageService](../../backend/src/main/java/com/theadbasket/backend/owner/PricingPackageService.java) | Domain | Validate and sort offers | `validateMinBooking`, `validateAndBuildPackages` |
| [BillboardListing](../../backend/src/main/java/com/theadbasket/backend/owner/BillboardListing.java) | Entity | Reconcile rows by day count | `mergePricingPackages` |
| [BillboardListingRepository](../../backend/src/main/java/com/theadbasket/backend/owner/BillboardListingRepository.java) | JPA | Count inventory and lock edits | `countByUserId`, `findByIdAndUserIdForUpdate` |

## 5. Configuration, Environment Variables & Constants

| Name / Property | Type | Default | Source | Purpose & Impact |
| --- | --- | --- | --- | --- |
| `MAX_LISTINGS_PER_OWNER` | int | 20 | OwnerListingService | Checked before create |
| [BookingDurationUnit](../../backend/src/main/java/com/theadbasket/backend/lov/BookingDurationUnit.java) | Enum | 1, 7, 30, 365 days | LOV package | Normalise days, weeks, months and years |
| `MAX_ALLOWABLE_RATE` | BigDecimal | 999999999999.99 | PricingPackageService | Upper bound for an explicit package calculation |

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

All calls require an OWNER bearer identity. No owner parameter is accepted. Use JSON for writes.

| Method and path | Body | Success |
| --- | --- | --- |
| `GET /api/owner/listings/{id}` | None | 200, owned listing |
| `POST /api/owner/listings` | [BillboardListingCreateRequest](../../backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingCreateRequest.java) | 201, new draft |
| `PATCH /api/owner/listings/{id}` | [BillboardListingUpdateRequest](../../backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingUpdateRequest.java) | 200, saved listing |

Example create request using a calculated base and a fixed promotional offer.

```json
{
  "name": "Wardha Road Board",
  "addressLine1": "Wardha Road",
  "city": "Nagpur",
  "state": "Maharashtra",
  "pincode": "440015",
  "type": "STATIC_HOARDING",
  "widthFt": 30,
  "heightFt": 15,
  "facing": "NORTH",
  "trafficType": "CITY_URBAN",
  "audienceType": "COMMUTERS",
  "startPrice": 1000,
  "minBookingValue": 1,
  "minBookingUnit": "MONTHS",
  "pricingPackages": [
    {"durationValue": 1, "durationUnit": "MONTHS", "rate": null, "isBase": true},
    {"durationValue": 3, "durationUnit": "MONTHS", "rate": 81000, "isBase": false}
  ]
}
```

[BillboardListingDto](../../backend/src/main/java/com/theadbasket/backend/owner/dto/BillboardListingDto.java) returns the ID, address fields, specifications, prices, normalised `minBookingDays`, status, reasons, featured flag, media, cover, packages and creation time. The example produces 30 minimum days and package totals of 30,000 and 81,000. Calendar ranges are a separate read.

### 6.2 Internal Service Contracts / Events *(If Applicable)*

Create calls `AvailabilityService.createInitialOwnerBlocks` with the saved ID and any `blockedRanges`. A creation notification links to My Listings. Its verification wording can appear while status is still DRAFT. The [registration service](../../backend/src/main/java/com/theadbasket/backend/registration/OwnerRegistrationService.java) also uses package validation for the first listing.

## 7. Data Model & Persistence

See [Flyway migrations](../../backend/src/main/resources/db/migration) V2–V3 for `billboard_listings` and `addresses`, V8 for booking fields and V10 for blocks. [V11](../../backend/src/main/resources/db/migration/V11__create_billboard_pricing_packages.sql) backfills offers and makes `(billboard_id, duration_days)` unique in `billboard_pricing_packages`. Matching durations retain their rows on merge. Missing durations are removed through orphan removal. No service cache is involved.

## 8. State & Lifecycle Management

Create and update are transactional. An invalid initial block can roll back creation. PATCH locks the owned row. Omitted or null package lists keep existing offers, even if only the daily price changes. An empty array fails on PATCH. Create with omitted or empty packages synthesises a base using minimum duration and daily price. A supplied list replaces the set by normalised duration.

A rejected edit clears its reason and returns to DRAFT. A metadata-only ACTIVE edit stays ACTIVE. The service rejects SUSPENDED. The dashboard's view-only treatment of pending cards is a UI restriction.

## 9. Security, Authorization & Validation

- [SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java) guards the namespace. The authenticated ID scopes lookups. The DTO validates lengths, PIN and ranges. Other selections require companion descriptions. Switching away clears the corresponding text.
- Width 1–200, height 1–100 and optional ground height 0–300 accept up to two fractional digits in the DTO. The wizard requires whole feet. A separate `clearGroundHeight` flag clears the value. Do not combine true with a supplied height.
- API starting price is positive with up to 12 integer and two fractional digits. The wizard imposes a tighter daily range. Durations allow 1–100 years or 1–1,000 of the other units.
- At most ten [package requests](../../backend/src/main/java/com/theadbasket/backend/owner/dto/PricingPackageRequest.java), one base, distinct day counts, notes up to 150 characters. Only the base may omit its rate. The service multiplies effective daily price by package days and rounds half up to two decimals.

## 10. Error Handling & Observability

Expect 401 without authentication, 403 for a different role, 404 for a missing account on create or absent or foreign listing on read or edit. HTTP 400 includes `LISTING_CAP_EXCEEDED`, `LISTING_SUSPENDED`, invalid lookup codes and `VALIDATION_FAILED`. Inspect field errors when present. The service logs create and edit IDs.

## 11. Dependencies

Spring MVC, Bean Validation, JPA, shared address and lookup types, availability and notification services. The [lookup controller](../../backend/src/main/java/com/theadbasket/backend/lov/LovController.java) lists supported categories and units.

## 12. Known Limitations, Trade-offs & Technical Debt

The create path counts before inserting. The edit lock does not serialise concurrent creates. The package validator checks for a single base but does not require its duration to equal the minimum booking. Inspect both values when an offer appears inconsistent.

## 13. Local Testing & Verification

Run from `backend/` using Java 25 and the project test configuration.

```sh
mvn -Dtest=OwnerListingControllerTest,OwnerListingServiceTest,OwnerListingPricingPackagesTest,PricingPackageValidationTest test
```

[Controller tests](../../backend/src/test/java/com/theadbasket/backend/owner/OwnerListingControllerTest.java) cover ownership, clearing height and invalid range rollback. [Service tests](../../backend/src/test/java/com/theadbasket/backend/owner/OwnerListingServiceTest.java) exercise partial updates. [Pricing persistence tests](../../backend/src/test/java/com/theadbasket/backend/owner/OwnerListingPricingPackagesTest.java) check base swaps, null, empty and recalculation cases. [Validation tests](../../backend/src/test/java/com/theadbasket/backend/owner/PricingPackageValidationTest.java) check duplicates, base count and caps. Full suite execution is pending.
