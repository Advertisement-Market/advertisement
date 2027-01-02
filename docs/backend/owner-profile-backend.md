# Backend Technical Document: Owner Profile and Notification Preferences

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Package | [com.theadbasket.backend.owner](../../backend/src/main/java/com/theadbasket/backend/owner) |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Owner Profile and Notification Preferences](../functional/owner-profile-and-preferences.md) |
| Linked Frontend Technical Doc | [Owner Profile and Notification Preferences](../frontend/owner-profile-frontend.md) |
| Related ADRs / PRs | [#72](../prs/PR-72-owner-profile-persistence.md) · [#74](../prs/PR-74-owner-profile-settings-frontend.md) · [#125](../prs/PR-125-flaky-notification-toggle-test.md) |

## 2. Purpose & Ownership Boundaries

The owner service assembles one profile from user, company and address records. Profile updates merge selected fields. Notification updates replace four stored choices in a separate transaction. Neither operation changes sign-in credentials, billing or inbox records.

## 3. Architecture & Component Interaction

```mermaid
sequenceDiagram
    participant UI as Profile tab
    participant C as OwnerProfileController
    participant S as OwnerProfileService
    participant R as JPA repositories
    UI->>C: Authenticated write
    C->>C: Bind and validate DTO
    alt Profile PATCH
        C->>S: updateProfile with principal ID
        S->>R: Find owner by user ID
        R-->>S: Profile with user and address
        S->>S: Check required values and apply patch
        S-->>C: Combined profile
    else Preferences PUT
        C->>S: updateNotificationPreferences
        S->>R: Find choices by user ID
        opt No preference row
            S->>R: Load owner for new row
        end
        S->>R: Save all four choices
        S-->>C: Persisted flags
    end
    C-->>UI: 200 on success
```

## 4. Key Classes & Responsibilities

| Class / Interface | Layer | Responsibility | Notes / Key Methods |
| --- | --- | --- | --- |
| [OwnerProfileController](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerProfileController.java) | Web | Obtain principal ID and validate write bodies | Four routes under `/api/owner` |
| [OwnerProfileService](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerProfileService.java) | Service | Enforce blank rules and manage choices | `loadProfile`, `setIfPresent`, `setOptional` |
| [OwnerProfileRepository](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerProfileRepository.java) | JPA | Find company and linked records | `findByUserId` |
| [OwnerNotificationPreferenceRepository](../../backend/src/main/java/com/theadbasket/backend/owner/OwnerNotificationPreferenceRepository.java) | JPA | Look up preferences through the owner | `findByOwnerUserId`, `save` |

## 5. Configuration, Environment Variables & Constants

| Name / Property | Type | Default | Source | Purpose & Impact |
| --- | --- | --- | --- | --- |
| Quote, tender, payment flags | Boolean | true | [OwnerNotificationPreferenceDto.defaults](../../backend/src/main/java/com/theadbasket/backend/owner/dto/OwnerNotificationPreferenceDto.java) and V12 | First read before a preference row exists |
| Weekly digest | Boolean | false | Same DTO and migration | Opt-in initial state |
| Field patterns | Java regex | [ValidationPatterns](../../backend/src/main/java/com/theadbasket/backend/common/validation/ValidationPatterns.java) | DTO annotations | Check submitted values before service updates |

The service defines no feature-specific environment switch. Keep defaults aligned with the client and database.

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints

Use a bearer token for an OWNER. No owner ID, path or query parameter is accepted to choose another account. Writes use JSON. Both GETs have no request body.

| Method and path | Input | 200 response |
| --- | --- | --- |
| `GET /api/owner/profile` | None | [OwnerProfileResponse](../../backend/src/main/java/com/theadbasket/backend/owner/dto/OwnerProfileResponse.java) |
| `PATCH /api/owner/profile` | [OwnerProfileUpdateRequest](../../backend/src/main/java/com/theadbasket/backend/owner/dto/OwnerProfileUpdateRequest.java), any subset | Full updated profile |
| `GET /api/owner/notification-preferences` | None | Stored choices or defaults |
| `PUT /api/owner/notification-preferences` | Four required non-null booleans | Saved choices in the same shape |

Profile fields are flat in the response. The middle two columns list all writable keys.

| Record | Cannot be blank when supplied | Clearable with an empty string | Read-only |
| --- | --- | --- | --- |
| User | `firstName` | `lastName`, `phone` | `email` |
| OwnerProfile | `companyName` | `companyPhone`, `companyRegNumber` | `gstNumber` |
| Address | `addressLine1`, `city`, `state`, `pincode` | `addressLine2`, `landmark` | None |

For example, this API patch changes the city, clears the phone and preserves the last name. The web form sends five fields together.

```json
{
  "city": "Pune",
  "phone": "",
  "lastName": null
}
```

A first preference GET returns this object without inserting a row. To enable the digest, PUT the entire object with `weeklyDigest` set to true.

```json
{
  "newQuoteRequests": true,
  "tenderBoardMatches": true,
  "paymentConfirmations": true,
  "weeklyDigest": false
}
```

### 6.2 Internal Service Contracts / Events *(If Applicable)*

`getProfile` and `updateProfile` map through `OwnerProfileResponse.from(profile)`. `getNotificationPreferences` maps an existing preference or calls `defaults()` without loading a missing profile. Only creation on the first PUT requires a separate `loadProfile`. These methods emit no delivery event.

## 7. Data Model & Persistence

[Flyway migrations](../../backend/src/main/resources/db/migration) V1–V3 establish `users`, `owner_profiles` and `addresses`. A profile has a unique `user_id` and links its address through `address_id`. [V12](../../backend/src/main/resources/db/migration/V12__create_owner_notification_preferences.sql) adds `owner_notification_preferences`. Its unique `owner_id` references **owner_profiles.id** with cascading deletion. The lookup starts with the authenticated **user** ID and traverses that relationship. There is no service-level cache.

## 8. State & Lifecycle Management

GET methods use read-only transactions. PATCH validates all mandatory values supplied before mutation. Omitted or null keys leave existing values intact. Present values are trimmed. Empty optional strings become null. JPA flushes changes to managed user, profile and address records at commit. The service does not explicitly save the profile.

PUT finds or creates the preference entity, assigns all four flags and calls `save`. The unique constraint enforces one row per profile. The read-then-create path has no explicit retry on competing first inserts. No version token orders concurrent replacements.

## 9. Security, Authorization & Validation

[SecurityConfig](../../backend/src/main/java/com/theadbasket/backend/config/SecurityConfig.java) requires OWNER. The controller passes `principal.id()` and applies `@Valid`. Email and GST are absent from the PATCH DTO. Controller tests verify that supplying them leaves both unchanged. Treat identity, contact and tax fields as private.

| Fields | Validation for supplied nonempty values |
| --- | --- |
| First and last names, city and state | Begin with a letter. Letters, spaces, periods, apostrophes and hyphens permitted. Names up to 80 characters, city and state up to 100. |
| Company and address | Company name up to 150, address lines up to 300 each, landmark up to 200. Shared patterns constrain punctuation. |
| Personal and company phone | Personal phone permits 10–20 characters from digits, plus, hyphen and whitespace. Company phone requires exactly ten digits. |
| Company registration and PIN | Registration uses 7–21 letters, digits or hyphens. PIN is six digits with a nonzero first digit. |

Selected free-text fields use [SanitizingTextDeserializer](../../backend/src/main/java/com/theadbasket/backend/common/validation/SanitizingTextDeserializer.java) before validation. It preserves empty strings for clearing. The service rejects blank mandatory fields even where a regex allows empty text.

## 10. Error Handling & Observability

| HTTP | Condition | Diagnostic |
| --- | --- | --- |
| 400 | Invalid profile fields, blank mandatory values or missing/null preference flag | `VALIDATION_FAILED` and field errors for validation failures |
| 401 / 403 | Unauthenticated / authenticated without OWNER | Check authentication and role before profile state |
| 404 | No owner profile on profile GET, PATCH or first preference creation | `OWNER_PROFILE_NOT_FOUND` |

[ApiError](../../backend/src/main/java/com/theadbasket/backend/common/web/ApiError.java) includes status, path, message and error code with optional field errors. No dedicated counters or application logging appear in the profile controller and service. A successful preference GET alone cannot confirm profile existence.

## 11. Dependencies

Spring MVC and Security, Jackson, Jakarta Bean Validation, Spring Data JPA and Flyway. [Overview](owner-dashboard-backend.md) reads GST for a separate onboarding check. This PATCH cannot complete that step by writing GST.

## 12. Known Limitations, Trade-offs & Technical Debt

A full PUT can overwrite choices edited elsewhere. A retained preference is evidence of storage only. This service does not select recipients, send notifications or schedule digests. The UI exposes five of twelve writable profile fields.

## 13. Local Testing & Verification

From `backend/` with Java 25 and the integration test prerequisites, run the focused tests.

```sh
mvn -Dtest=OwnerProfileControllerTest,OwnerProfileServiceTest test
```

[OwnerProfileControllerTest.java](../../backend/src/test/java/com/theadbasket/backend/owner/OwnerProfileControllerTest.java) covers access checks, guarded fields, missing profile, invalid phone and PIN, preference readback and incomplete PUT. [OwnerProfileServiceTest.java](../../backend/src/test/java/com/theadbasket/backend/owner/OwnerProfileServiceTest.java) checks partial and empty patches, optional clearing, defaults without writes and create versus update. Suite execution is pending.
