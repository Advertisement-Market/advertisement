# The AdBasket — Backend

REST API for The AdBasket OOH advertising marketplace. This implements **authentication
(registration + login)** on a professional, layered, JWT-secured foundation. The rest of the
domain (billboards, agencies, tenders, bids, campaigns, quotes) is built on top of this.

**Auth model:** BCrypt-hashed passwords, stateless JWT **access tokens** (HS256, 15 min) +
opaque **refresh tokens** (7 days, stored in the DB, single-use / rotated on refresh).
Three account roles: `ADVERTISER`, `OWNER`, `AGENCY`.

## Tech stack

| Purpose            | Technology             | Version   |
| ------------------ | ---------------------- | --------- |
| Language           | Java (LTS)             | 25        |
| Framework          | Spring Boot            | 4.1.0     |
| Build              | Maven                  | 3.9.11    |
| Security           | Spring Security        | 7.1.0     |
| Auth tokens        | jjwt (JWT)             | 0.12.6    |
| Persistence        | Spring Data JPA        | 4.1.0     |
| Migrations         | Flyway                 | 12.4.0    |
| Metrics / observ.  | Micrometer             | 1.17.0    |
| Prod database      | PostgreSQL             | 18.4      |
| JDBC driver        | PostgreSQL JDBC        | 42.7.13   |
| Dev / test database| H2                     | 2.4.240   |
| Unit testing       | Mockito                | 5.22.0    |
| Integration testing| Testcontainers         | 1.21.4 \* |

Spring Boot's parent BOM manages Spring Security / Data JPA versions by the Boot version;
Flyway, Micrometer, H2, PostgreSQL, Mockito and Testcontainers are pinned in `pom.xml`.

\* The plan specified Testcontainers `2.0.3`, but that version exists only for the umbrella
`testcontainers-bom` — the actual `junit-jupiter` / `postgresql` modules top out at `1.21.4`,
so the modules are pinned there. All other versions resolve exactly as planned.

## Prerequisites

- **JDK 25** (Temurin 25 recommended) with `JAVA_HOME` pointing at it
- **Maven 3.9+** (or add the wrapper — see below)
- **Docker** — only for the Testcontainers integration test
- **PostgreSQL 18** — only for the `prod` profile

## Project layout

```
backend/
├── pom.xml
├── docker/pg_cron/  # pg_cron-enabled Postgres image + init SQL (refresh-token cleanup)
└── src/
    ├── main/
    │   ├── java/com/theadbasket/backend/
    │   │   ├── TheAdBasketApplication.java
    │   │   ├── config/       # SecurityConfig, JwtProperties, JpaConfig (auditing), CORS
    │   │   ├── security/     # JwtService, JwtAuthenticationFilter, SecurityUser,
    │   │   │                 #   CustomUserDetailsService, RestAuthenticationEntryPoint (401),
    │   │   │                 #   RestAccessDeniedHandler (403), SecurityErrorResponseWriter
    │   │   ├── common/       # web/ (ApiError, GlobalExceptionHandler) + exception/ (AppException +
    │   │   │                 #   typed subclasses) + error/ (ErrorCode catalog) + logging/ (LoggingAspect)
    │   │   ├── lov/          # Billboard lists-of-values: config-driven BillboardType/TrafficType/
    │   │   │                 #   AudienceType (+ static FacingDirection), LovService, LovController
    │   │   ├── user/         # User (entity), Role (enum), UserRepository
    │   │   ├── auth/         # AuthController/Service, RefreshToken(+repo/service), dto/
    │   │   ├── advertiser/   # AdvertiserProfile + CampaignBrief (+repos)
    │   │   ├── owner/        # OwnerProfile + BillboardListing (+repos)
    │   │   ├── agency/       # AgencyProfile + PortfolioItem (+repo)
    │   │   ├── registration/ # RegistrationController/Service + role request DTOs
    │   │   └── web/          # PingController (GET /api/ping)
    │   └── resources/
    │       ├── application.yml                # common config + app.jwt.* + spring.messages + logging levels
    │       ├── application-dev.yml            # H2 (default)
    │       ├── application-prod.yml           # PostgreSQL
    │       ├── messages.properties            # error-message catalog (keyed by ErrorCode)
    │       └── db/migration/V1__init.sql      # Flyway: users + refresh_tokens
    └── test/                                  # unit (Mockito) + MockMvc flow (H2) + Testcontainers IT
```

## Running

Dev profile (in-memory H2, default):

```bash
cd backend
mvn spring-boot:run
```

The API starts on `http://localhost:8080`.

Production profile (PostgreSQL) — copy `.env.example` to `.env`, set the values, then:

```bash
mvn spring-boot:run -Dspring-boot.run.profiles=prod
```

Build a runnable jar:

```bash
mvn clean package
java -jar target/backend-0.0.1-SNAPSHOT.jar
```

## Endpoints

| Method | Path                            | Auth | Description                                        |
| ------ | ------------------------------- | ---- | ------------------------------------------------- |
| POST   | `/api/auth/register`            | —    | Basic account (used by the quick auth modal)       |
| POST   | `/api/auth/register/advertiser` | —    | Full advertiser wizard → account + profile + brief |
| POST   | `/api/auth/register/owner`      | —    | Full owner wizard → account + profile + listing    |
| POST   | `/api/auth/register/agency`     | —    | Full agency wizard → account + profile             |
| POST   | `/api/auth/login`               | —    | Authenticate → tokens + user                       |
| GET    | `/api/lov/billboard-types`      | —    | Config-driven billboard-type options (`{code,label}`) |
| GET    | `/api/lov/traffic-types`        | —    | Config-driven traffic-type options                 |
| GET    | `/api/lov/audience-types`       | —    | Config-driven audience-type options                |
| GET    | `/api/lov/facing-directions`    | —    | Static facing-direction options (8 compass points) |
| GET    | `/api/lov/booking-duration-units` | — | Static min-booking units (Days / Weeks / Months)   |
| POST   | `/api/auth/forgot-password` | — | Start a password reset → always `204` (no account enumeration) |
| POST   | `/api/auth/reset-password`  | — | Complete a reset with the emailed code + new password → `204` |
| POST   | `/api/auth/refresh`    | —    | Exchange refresh token for a new pair (rotates)    |
| POST   | `/api/auth/logout`     | —    | Revoke a refresh token → `204`                     |
| GET    | `/api/auth/me`         | ✅   | Current user (Bearer access token)                 |
| GET    | `/api/owner/profile`   | OWNER | Owner profile (user + company + address)          |
| PATCH  | `/api/owner/profile`   | OWNER | Partial profile update (email & GST are read-only) |
| GET    | `/api/owner/notification-preferences` | OWNER | Notification channel preferences (defaults when unset) |
| PUT    | `/api/owner/notification-preferences` | OWNER | Replace all four notification flags           |
| GET    | `/api/billboards/featured?limit=4` | — | HomePage showcase: ACTIVE listings, featured first (limit 1–12) |
| PATCH  | `/api/admin/listings/{id}/featured` | ADMIN | Feature / unfeature an ACTIVE listing (`{"featured":true}`) |
| GET    | `/api/ping`            | —    | Liveness JSON                                      |
| GET    | `/actuator/health`     | —    | Health check                                       |
| GET    | `/actuator/prometheus` | —    | Prometheus metrics                                 |
| —      | `/h2-console`          | —    | H2 web console (dev profile only)                  |

Example:

```bash
curl -X POST http://localhost:8080/api/auth/register -H 'Content-Type: application/json' \
  -d '{"firstName":"Rahul","lastName":"Sharma","email":"rahul@example.com",
       "phone":"+91 98765 43210","role":"ADVERTISER","password":"Passw0rd!"}'

curl http://localhost:8080/api/auth/me -H "Authorization: Bearer <accessToken>"
```

## Error responses

Every error returns a consistent `ApiError` JSON body. Messages are **not** hardcoded at the
throw site — each error carries a stable, machine-readable **`errorCode`** and its human text is
resolved from `messages.properties` via Spring's `MessageSource`.

```json
{
  "timestamp": "2026-09-04T12:34:56.789Z",
  "status": 409,
  "error": "Conflict",
  "errorCode": "EMAIL_ALREADY_EXISTS",
  "message": "An account already exists for email: rahul@example.com",
  "path": "/api/auth/register"
}
```

- **`errorCode`** — an `ErrorCode` enum name (see
  `common/error/ErrorCode.java`). Clients should branch on this, not on `message` text.
- **`message`** — display text from `messages.properties`; supports `{0}` placeholders
  interpolated from the throw site (email, role, password min/max, …).
- **`fieldErrors`** — present only for `400` bean-validation failures (`errorCode:
  VALIDATION_FAILED`); a `field → message` map. Omitted otherwise.

**Adding / changing an error:** add a constant to `ErrorCode` with a message key, add that key to
`messages.properties`, and throw the matching exception (`BadRequestException`,
`ResourceNotFoundException`, `TokenRefreshException`, `InvalidGoogleTokenException`, …) with the
code plus any args. **Localization:** drop in a `messages_<lang>.properties` (e.g.
`messages_hi.properties`) — no code change needed.

## Config-driven lookups (LOVs)

Billboard **type**, **traffic type** and **audience type** are config-driven lists-of-values rather
than free text. Each is a `LovType` enum in `lov/` whose constants are the stable **codes** stored on
`billboard_listings` (e.g. `STATIC_HOARDING`); the human-readable **labels** live in
`messages.properties` under `lov.<category>.<CODE>`, so wording and locale variants change without a
recompile.

**Facing direction** is a **static** LOV: the eight compass points never change, so `FacingDirection`
bakes its labels into the enum (no config lookup). It is served the same way at
`GET /api/lov/facing-directions` and validated the same way (`INVALID_FACING_DIRECTION`), but has no
`OTHER`/companion column.

**Minimum booking duration** is captured as a **value + unit** (two dropdowns): the owner picks a
number and a `BookingDurationUnit` (`DAYS` / `WEEKS` / `MONTHS`, a static LOV served at
`GET /api/lov/booking-duration-units`). The backend stores what the owner chose (`min_booking_value`,
`min_booking_unit`) **and** the duration normalized to days (`min_booking_days = value × unit`, where
a month is a flat **30 days**) so availability/pricing can compare listings on one scale. An unknown
unit is rejected with `INVALID_BOOKING_DURATION_UNIT`; the value must be a positive integer.

- **Dropdown data:** `GET /api/lov/{billboard-types,traffic-types,audience-types}` returns
  `[{ "code": "STATIC_HOARDING", "label": "Static Hoarding" }, …]` (public, no auth) for the owner form.
- **Validation:** owner registration rejects any value outside the configured list with `400` and a
  specific `errorCode` (`INVALID_BILLBOARD_TYPE` / `INVALID_TRAFFIC_TYPE` / `INVALID_AUDIENCE_TYPE`).
  Submissions may send either the code or the label (case-insensitive); the canonical code is stored.
- **"Other":** each list includes an `OTHER` code. When selected, the caller's free text is sent in the
  companion field (`typeOther` / `trafficTypeOther` / `audienceTypeOther`) and persisted in the matching
  `*_other` column; for any non-`OTHER` value the companion column stays null. The companion text is
  **required** when `OTHER` is selected — a class-level `@RequiredOtherText` bean-validation constraint
  rejects an empty description with a `400` field error.
- **Adding a value:** add a constant to the enum, add its `lov.<category>.<CODE>` label to
  `messages.properties` — the endpoint and validation pick it up automatically.

> **Frontend contract:** to use `OTHER`, the client must send `type=OTHER` (or traffic/audience) plus
> the free text in the `*Other` field. Predefined selections keep working by sending the label as today.

## Free-text field validation

Owner-flow free-text fields are validated for **character set**, not just length, so garbage such as
`City123!@#` or an all-symbol name is rejected with `400 VALIDATION_FAILED` instead of being persisted
(issue #114). The reusable `@Pattern` regexes live in `common/validation/ValidationPatterns.java` and
mirror the frontend validators in `frontend/src/lib/validators.js`:

- **City / state** (`CITY_STATE`) — letters, spaces and `. ' -` only.
- **Person name** (`PERSON_NAME`) — first/last name; same set as city/state.
- **Display name** (`DISPLAY_NAME`) — billboard/company name; letters, digits and basic punctuation,
  must contain at least one alphanumeric.
- **Address line** (`ADDRESS_LINE`) — like a display name plus the `#` unit marker.
- **Footfall** (`FOOTFALL_OPTIONAL`) — digits, letters and a few separators.
- **Company registration / CIN** (`COMPANY_REG_OPTIONAL`) — optional; 7–21 letters, digits or hyphens.

Each pattern also matches the empty string, so a blank **required** field still reports the single
`@NotBlank` "… is required" error rather than colliding with a format error. PATCH DTOs that have no
`@NotBlank` (e.g. the billboard update) use the strict `*_REQUIRED` variants, which reject a
present-but-blank value while still treating `null` as "leave unchanged". `@SanitizeText` strips markup
during deserialization *before* these patterns run. LOV-backed fields (type, facing, traffic, audience)
are validated against their configured lists (see above), not by these patterns.

## Logging

Method **entry/exit + elapsed time** are logged automatically for every `@RestController` and
`@Service` by `common/logging/LoggingAspect` (an AOP `@Around` advice) — no per-method boilerplate.

```
DEBUG ... LoggingAspect : → AuthController.register()
DEBUG ... LoggingAspect :   → AuthService.register()
INFO  ... AuthService    : Registered account id=1 role=OWNER (local)
DEBUG ... LoggingAspect :   ← AuthService.register() [623 ms]
DEBUG ... LoggingAspect : ← AuthController.register() [637 ms]
```

- **Never logs argument or return values** — requests carry passwords, JWTs, refresh tokens, and
  PII, so only class/method/timing are recorded. Business-significant events stay as explicit
  `INFO`/`WARN` logs in the services (registration, login, token issuance, …).
- **Level-driven:** entry/exit is `DEBUG`. The `com.theadbasket` logger is **DEBUG in dev**, **INFO
  in prod** (so the tracing is off in prod); override anywhere with `LOG_LEVEL_APP`.
- Servlet filters are intentionally out of scope (proxying a filter breaks it), so the aspect
  targets `@RestController` + `@Service` only (public methods).

## Email (SMTP)

Outbound transactional email goes through the `email/EmailService` **interface**, so callers
never depend on a transport and the mechanism is swappable. Two implementations are selected
by `app.mail.enabled`:

- **`SmtpEmailService`** (`app.mail.enabled=true`) — sends through Spring's auto-configured
  `JavaMailSender`. Dispatch is **asynchronous** (a dedicated, bounded `emailTaskExecutor` in
  `config/AsyncConfig`) so a slow SMTP host never blocks a request thread, and **best-effort**
  — a send failure is logged and swallowed, never propagated to the caller's transaction.
- **`LoggingEmailService`** (mail disabled/unset — the dev/test/CI default) — a no-op sink
  that logs intent and sends nothing. It needs no `JavaMailSender`, so the app boots with no
  SMTP config at all. It logs only recipient + subject, never the body (which may carry reset
  tokens). A future provider (SES, Resend, …) is just another `EmailService` implementation.

Recipient addresses are masked in logs (`j***@example.com`).

- **Switching it on:** `MAIL_ENABLED` (bound to `app.mail.enabled`) defaults to `false`, so
  dev and CI never send mail (`LoggingEmailService` is wired). Set it `true`, with a host, in
  any environment that should actually deliver.
- **Health:** `management.health.mail.enabled=false` keeps the SMTP ping out of
  `/actuator/health`, so the API (and its Docker healthcheck) stays up even when mail is down.
- **Transport:** configured under `spring.mail.*` from env vars — `MAIL_HOST`/`MAIL_PORT`
  (default `localhost:1025`), `MAIL_USERNAME`/`MAIL_PASSWORD`, `MAIL_SMTP_AUTH`,
  `MAIL_SMTP_STARTTLS`. Envelope "From" is `MAIL_FROM` / `MAIL_FROM_NAME`. See
  [`.env.example`](.env.example).
- **Local dev:** run a fake SMTP inbox so nothing reaches real mailboxes, e.g. Mailpit:
  ```bash
  docker run -d --name mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit
  ```
  then set `MAIL_ENABLED=true` and open the web UI at <http://localhost:8025>.
- **Production:** point the same transport at a real provider. A Gmail account works for low
  volume (`smtp.gmail.com:587`, auth + STARTTLS, a 16-char **App Password** — requires 2FA on
  the account, and is rate-limited to ~500/day), but a transactional provider (Amazon SES,
  SendGrid, Mailgun, Postmark, Brevo) is preferred for deliverability at scale.
- **Usage:** `emailService.sendHtmlEmail(to, subject, htmlBody)` returns a
  `CompletableFuture<Void>` callers may ignore (fire-and-forget) or await.

## Password reset (OTP)

Self-service reset via an emailed one-time code, handled by `auth/PasswordResetService`:

- **`POST /api/auth/forgot-password`** `{ email }` → always `204`. If an enabled account exists,
  a 6-digit code is emailed (through `EmailService`); otherwise nothing is sent. The response is
  identical either way, so the endpoint cannot be used to discover which emails have accounts.
- **`POST /api/auth/reset-password`** `{ email, otp, newPassword }` → `204` on success. The code
  is checked **constant-time**, the new password runs through the `app.auth.*` policy, and on
  success the account's refresh tokens are revoked (other sessions are signed out). A wrong code
  **and** an unknown account both return the same generic `RESET_CODE_INVALID` (400).

> **Interim code.** Per-account code generation, persistence, expiry, and rate limiting are
> tracked in issue #76. Until that lands, a single fixed code is accepted for every account —
> `app.auth.password-reset.fixed-code` (`AUTH_PASSWORD_RESET_CODE`, default `123456`). The code
> is never generated per request and never stored. Swapping in real, persisted codes is a
> drop-in change behind the same constant-time check.

## Refresh-token cleanup

Refresh tokens are pure housekeeping once expired/rotated, so old rows are deleted after **30 days**.
The cleanup runs **inside PostgreSQL via the `pg_cron` extension** (not an app scheduler) — it fires
once in the database no matter how many backend instances run, so there's no multi-instance
duplication to guard against.

- **Job:** daily at 03:00, `DELETE FROM refresh_tokens WHERE created_ts < now() - interval '30 days'`.
  Migration `V4` indexes `created_ts` so the sweep uses an index range scan, not a full table scan.
- **Enabling it** (opt-in; the stock `postgres:16-alpine` has no pg_cron):
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.pgcron.yml up -d --build
  ```
  See [`docker/pg_cron/README.md`](docker/pg_cron/README.md) for the image, `shared_preload_libraries`
  requirement, and verification queries.
- **App side:** `RefreshTokenRepository.deleteByCreatedAtBefore(cutoff)` holds the same DELETE
  predicate as a tested (`RefreshTokenRepositoryTest`), manual-trigger fallback.
- Dev/test run on **H2**, which has no pg_cron — the scheduled job exists only against PostgreSQL;
  the predicate itself is covered by the H2 repository test.

## Testing

```bash
mvn test              # unit + context tests (H2)
mvn verify            # also runs the Testcontainers IT (needs Docker)
```

- `AuthServiceTest` — Mockito unit test for registration (no Spring context).
- `AuthFlowIntegrationTest` — full MockMvc flow (register → login → `/me`, forgot → reset → login, 409/401/400 cases) on H2.
- `PasswordResetServiceTest` — Mockito unit test for OTP reset: non-enumerating dispatch, constant-time code check, password-policy delegation, and session revocation.
- `RefreshTokenRepositoryTest` — `@DataJpaTest` (H2) for the age-based cleanup DELETE predicate.
- `TheAdBasketApplicationTests` — context boots under H2 + Flyway.
- `UserRepositoryIT` — runs against real PostgreSQL 18 via Testcontainers (**Docker required**).
- `SmtpEmailServiceTest` / `LoggingEmailServiceTest` — unit tests for HTML mail composition and best-effort failure handling (mocked `JavaMailSender`), and for the no-op logging sink used when mail is disabled.

## Media uploads

Billboard media is attached to a listing through the owner media-sync pipeline
(`POST /api/owner/listings/{id}/media/sync`). Each file carries a `MediaCategory`:

| Category            | Kind     | Limit | Storage / handling                               |
| ------------------- | -------- | ----- | ------------------------------------------------ |
| `DAY_PHOTO`         | Gallery  | 10 (min 2) | Re-encoded, EXIF-rotated, downscaled image  |
| `NIGHT_PHOTO`       | Gallery  | 5     | Re-encoded, downscaled image                     |
| `SURROUNDING_PHOTO` | Gallery  | 5     | Re-encoded, downscaled image                     |
| `VIDEO`             | Gallery  | 1     | MP4/MOV, stored as-is (max 50MB)                 |
| `OWNERSHIP_DOC`     | Document | 1     | PDF/JPG/PNG, stored as-is (max 20MB)             |
| `APPROVAL_DOC`      | Document | 1     | PDF/JPG/PNG, stored as-is (max 20MB)             |

Gallery media live under `uploads/billboards/{listingId}/` and are served publicly from
`/api/media/**`. Legal **documents** are private: they live under `uploads/documents/{listingId}/`,
the public media path **denies** `/api/media/documents/**`, and they are served only through the
authenticated, ownership-checked endpoint `GET /api/owner/listings/{id}/media/{mediaId}/raw`.
Content types are sniffed from the file bytes with Apache Tika, so a spoofed extension is rejected.

## Owner profile & notification preferences

The Owner Portal Profile page is backed by `OwnerProfileController` under `/api/owner/**`
(`ROLE_OWNER`):

- `GET /api/owner/profile` returns the owner's identity (`User`), company data (`OwnerProfile`)
  and linked `Address` in one object. `PATCH /api/owner/profile` is a partial update: a `null`
  field keeps the stored value, a blank value for a NOT NULL-backed field (`firstName`,
  `companyName`, `addressLine1`, `city`, `state`, `pincode`) is rejected with `400`, and `email`
  and `gstNumber` are not accepted here (guarded / read-only).
- `GET /api/owner/notification-preferences` returns the four flags
  (`newQuoteRequests`, `tenderBoardMatches`, `paymentConfirmations`, `weeklyDigest`); when an owner
  has no row yet it returns the defaults (first three `true`, `weeklyDigest` `false`) **without
  writing**, so concurrent reads never race on the `uq_owner_notif_prefs` constraint.
  `PUT /api/owner/notification-preferences` is a full replacement (all four flags `@NotNull`) and
  upserts the row.

## Public billboard showcase

The HomePage "Featured" section is backed by `BillboardShowcaseController` (package
`com.theadbasket.backend.billboard`), permitted for anonymous `GET` under `/api/billboards/**`:

- `GET /api/billboards/featured?limit=4` returns up to `limit` (default 4, clamped to 1–12)
  **ACTIVE** listings, admin-featured first, then newest. Responses carry
  `Cache-Control: public, max-age=30, stale-while-revalidate=60`. An empty database returns `[]`
  — never placeholder listings.
- Each item is a `PublicShowcaseBillboardDto`, a marketing-safe view deliberately separate from
  `BillboardListingDto`: no owner/user id or contact details, no street address or PIN code, no
  rejection/suspension reason, and only one cover photo (the owner-marked cover, else the first
  daylight photo; legal documents and videos are never candidates).
- `availableToday` is `false` when an owner block, a confirmed booking, or an unexpired booking
  hold covers today's date **in IST**; it is computed for all cards in one query.
- Admins curate with `PATCH /api/admin/listings/{id}/featured` (`{"featured": true|false}`, field
  required). Only ACTIVE listings can be featured (`400 INVALID_STATUS_TRANSITION` otherwise,
  for example "Cannot transition listing from DRAFT to FEATURED.").
  The flag (`billboard_listings.is_featured`, migration V16) is cleared automatically whenever a
  listing leaves ACTIVE — suspension, or re-review after an edit — so it must be re-featured
  explicitly once it is ACTIVE again.

## Maven wrapper (optional)

Not committed yet. To add it so contributors don't need a matching global Maven:

```bash
mvn wrapper:wrapper -Dmaven=3.9.11
```

## Notes

- Flyway owns the schema; JPA `ddl-auto` is `validate` (never mutates the DB).
- Public paths: the auth endpoints (except `/me`), `/api/ping`, actuator health/metrics, H2 console.
  Everything else requires a valid Bearer token; unauthenticated requests get a JSON `401`
  (`AUTHENTICATION_REQUIRED`). Signed-in users without the route's role (for example an owner
  calling `/api/admin/**`) get a JSON `403` (`ACCESS_DENIED`) for the real request path.
- Both bodies are written directly by the security filter chain (`SecurityErrorResponseWriter`),
  never via `sendError`: a container re-dispatch to `/error` runs unauthenticated and used to turn
  every 403 into a 401. MockMvc does not perform that dispatch, so status-code checks for the
  security layer belong in `RoleAccessHttpIntegrationTest` (real embedded server).
- Invalid listing status changes return `400 INVALID_STATUS_TRANSITION` with
  "Cannot transition listing from {current} to {target}." (`ListingStatusTransitionMessageIntegrationTest`).
- **Set `JWT_SECRET`** (>= 32 chars) in every non-dev environment — the default is dev-only.
- CORS is open to `http://localhost:5173` (Vite) for the upcoming frontend integration.
- Passwords are BCrypt-hashed and never returned; refresh tokens are rotated (single-use).
- Login and other Spring authentication failures return a generic `INVALID_CREDENTIALS` error so
  the API never reveals whether an account exists for a given email.
