# PR #129 — Server-side free-text validation for owner flows

- **Closes:** [Issue #114](https://github.com/Advertisement-Market/advertisement/issues/114)
- **Related:** [Issue #102](https://github.com/Advertisement-Market/advertisement/issues/102) (dimension range)
- **Author:** @AshuLaley
- **Date:** 2026-12-13
- **Modules:** `backend/.../common/validation`, `backend/.../registration/dto`, `backend/.../owner/dto`

## 1. Problem

The **Security & Data Hardening – Owner Flows** umbrella (#114) flagged that several
owner free-text fields were validated for length only (`@Size` + `@SanitizeText`),
with no character-set check. The server therefore accepted and persisted garbage
such as `City123!@#` or an all-symbol billboard name, even though the client already
restricted these inputs — a client/server validation gap.

## 2. Expected behaviour (from the issue)

- Reject invalid-format free-text (name, city, state, footfall) server-side, not just
  by length.
- Keep the backend rules aligned with the existing frontend validators.
- Confirm the already-good items (width/height bounds, ownership checks, upload safety)
  rather than regress them.

## 3. Backend changes

New reusable `@Pattern` constants in
`common/validation/ValidationPatterns.java`, mirroring
`frontend/src/lib/validators.js`:

```java
public static final String CITY_STATE   = "^$|^[\\p{L}][\\p{L} .'\\-]*$";
public static final String PERSON_NAME  = "^$|^[\\p{L}][\\p{L} .'\\-]*$";
public static final String DISPLAY_NAME = "^$|^(?=.*[\\p{L}0-9])[\\p{L}0-9 &.,'()/+\\-]+$";
public static final String ADDRESS_LINE = "^$|^(?=.*[\\p{L}0-9])[\\p{L}0-9 #&.,'()/+\\-]+$";
public static final String FOOTFALL_OPTIONAL = "^$|^(?=.*[\\p{L}0-9])[\\p{L}0-9 ,./+~\\-]+$";
public static final String COMPANY_REG_OPTIONAL = "^$|^[A-Za-z0-9\\-]{7,21}$";
// Strict (non-blank) variants for PATCH fields with no @NotBlank:
public static final String CITY_STATE_REQUIRED   = "^[\\p{L}][\\p{L} .'\\-]*$";
public static final String DISPLAY_NAME_REQUIRED = "^(?=.*[\\p{L}0-9])[\\p{L}0-9 &.,'()/+\\-]+$";
public static final String ADDRESS_LINE_REQUIRED = "^(?=.*[\\p{L}0-9])[\\p{L}0-9 #&.,'()/+\\-]+$";
```

Design notes:

- **Empty-allowing by default.** Every charset pattern also matches `""`. Presence is
  enforced by `@NotBlank` and length by `@Size`, so `@Pattern` gates only the character
  set. This keeps a blank *required* field reporting the single "… is required" error
  instead of colliding with a format error on the same `fieldErrors` key.
- **Strict `*_REQUIRED` variants** are used on PATCH fields that carry no `@NotBlank`
  (the billboard update DTO), where `null` means "leave unchanged" but a supplied value
  must be a real, non-blank, valid one.
- `@SanitizeText` strips markup during deserialization *before* these patterns run.
- The Unicode letter class `\p{L}` is used (slightly more permissive than the frontend's
  ASCII class) so legitimate non-ASCII names are not rejected while symbol/digit garbage
  still is.

Applied across the owner-flow DTOs:

| DTO | Fields |
| :--- | :--- |
| `OwnerRegistrationRequest` | firstName, lastName, companyName, companyRegNumber, addressLine1/2, landmark, city, state |
| `OwnerOnboardingRequest` | firstName, lastName, companyName, companyRegNumber, addressLine1/2, landmark, city, state |
| `OwnerProfileUpdateRequest` (PATCH) | firstName, lastName, companyName, companyRegNumber, addressLine1/2, landmark, city, state |
| `BillboardListingRequest` | name, addressLine1/2, landmark, city, state, footfall |
| `BillboardListingCreateRequest` | name, addressLine1/2, landmark, city, state, footfall |
| `BillboardListingUpdateRequest` (PATCH) | name, addressLine1/2, landmark, city, state, footfall |

The optional **company registration / CIN** number (`companyRegNumber` on the three owner
account DTOs) is gated by `COMPANY_REG_OPTIONAL` — blank, or 7–21 letters/digits/hyphens —
mirroring the frontend `COMPANY_REG_RE`, so values like `!@#$` or `123` no longer pass.

LOV-backed fields (type, facing, traffic, audience) are unchanged — they are validated
against their configured lists (`INVALID_BILLBOARD_TYPE`, etc.).

## 4. Other umbrella items

- **Width / height server bounds** — already enforced via `@DecimalMax(200)` /
  `@DecimalMax(100)` on all three billboard DTOs; verified present, no change needed.
- **Authorization audit** — confirmed every owner mutation enforces ownership
  (`OwnerListingService` throws `NOT_FOUND` when `listing.user.id != userId`); no change.
- **Upload safety** — confirmed uploads are byte-sniffed against a MIME allowlist and
  images re-encoded (`LocalFileStorageService`); no change.
- **One-off data cleanup** — not applicable to the current in-memory H2 database, which
  resets on each boot (no persisted rows to sanitise). The new constraints prevent new
  garbage; a Flyway cleanup can be added if/when a persistent database is introduced.

## 5. Verification

| Check | Result |
| :--- | :--- |
| New `FreeTextFormatValidationTest` | 44 / 44 pass |
| Backend `AddressValidationTest` / `BillboardDimensionsValidationTest` | 20 / 20, 2 / 2 pass |
| Backend full suite (`mvn test`) | 541 pass, 0 failures, 9 skipped |
| `mvn compile` | clean |

New tests assert: city/state with digits or symbols is rejected with the field message;
all-symbol names and bad footfall are rejected; legitimate names with spaces,
apostrophes, `&` and digits pass; a company registration number with bad characters or
out-of-range length is rejected while valid CINs pass; PATCH `null` leaves a field
unchanged while a present garbage value is rejected.

## 6. Scope boundaries

- **Frontend parity:** city/state format validators are already wired into both owner
  forms (`v.city()` / `v.state()`), and the footfall input already strips to digits and
  commas, so those stay in sync. Adding client-side format validators for billboard /
  company **name** and **address** (so the rare garbage case surfaces before submit
  rather than as a server `400`) is a recommended fast-follow, left out here to keep this
  change backend-focused.
- Advertiser and agency registration DTOs were left unchanged — this issue scopes to
  owner flows.
