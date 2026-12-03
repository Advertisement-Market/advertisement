# Backend Technical Document: Transactional Email (SMTP) Support

- **PR Link / Ticket:** Advertisement-Market/advertisement#79 (closes #77)
- **Author:** @AshuLaley
- **Date:** 2026-12-02
- **Module / Package:** `backend/src/main/java/com/theadbasket/backend/email`

---

## 1. Overview & Business Requirements

- **Goal:** Add the foundational outbound-email capability the application was missing. Before this change there was no mail dependency, no SMTP configuration, and no mail-sending code anywhere in the backend, which blocked any feature that needs to reach a user's inbox.
- **User Impact:** No direct, user-visible change in this PR. This is infrastructure that unblocks user-facing flows — most immediately self-service password reset / OTP (#76), and later email verification and transactional notices — which affect every persona (Advertiser, Billboard Owner, Agency, Admin) once built on top.
- **Functional Requirements:**
  - A reusable service can send a transactional HTML email through a configured SMTP transport.
  - Sending is off by default so development and CI never dispatch real mail; it is enabled per environment.
  - Credentials and transport settings come from environment variables, never committed.
  - A slow or unreachable SMTP host must not block request threads, and a mail failure must not break the caller's transaction.

---

## 2. Technical Architecture & Component Flow

- **Interface & implementations:** Callers depend on the `EmailService` **interface**, not a transport, so the mechanism is swappable. The concrete bean is chosen at startup by `app.mail.enabled` (via `@ConditionalOnProperty`), not by an in-method flag:
  - `SmtpEmailService` (`app.mail.enabled=true`) — the real sender over `JavaMailSender`.
  - `LoggingEmailService` (disabled/unset — the dev/test/CI default) — a no-op sink that requires no `JavaMailSender`, so the context boots with no SMTP configuration at all.
  A future provider (Amazon SES, Resend, …) is a drop-in `EmailService` implementation; calling code is unchanged.
- **High-Level Flow:** A caller invokes `emailService.sendHtmlEmail(to, subject, html)`. `SmtpEmailService` annotates the method `@Async("emailTaskExecutor")`, so it is handed to a dedicated bounded thread pool and returns a `CompletableFuture<Void>` immediately. On the worker thread it composes a UTF-8 HTML `MimeMessage` via `MimeMessageHelper` and dispatches it through Spring Boot's auto-configured `JavaMailSender`. Any transport error is caught, logged (with the recipient masked), and swallowed so the originating transaction is never affected. When mail is disabled, `LoggingEmailService` records intent and sends nothing.
- **Architectural Diagram (Mermaid):**
  ```mermaid
  sequenceDiagram
      autonumber
      actor Caller as Domain Service
      participant Email as EmailService (interface)
      participant Exec as emailTaskExecutor
      participant Sender as JavaMailSender
      participant SMTP as SMTP Host

      Caller->>Email: sendHtmlEmail(to, subject, html)
      Email-->>Caller: CompletableFuture<Void> (returns immediately)
      alt app.mail.enabled=true (SmtpEmailService)
          Email->>Exec: run on pooled worker thread
          Exec->>Sender: compose + send MimeMessage
          Sender->>SMTP: SMTP transport
          SMTP-->>Sender: 250 OK / error
          Note over Email: errors are logged and swallowed (best-effort)
      else disabled (LoggingEmailService)
          Note over Email: log recipient + subject, send nothing
      end
  ```

---

## 3. API Specification & Contracts

This PR introduces **no new HTTP endpoints**. It adds an internal `EmailService` abstraction consumed by other backend components, not by external clients. The first HTTP surface that uses it will be delivered with the password-reset work (#76) and documented there.

- **Public method contract:** `CompletableFuture<Void> sendHtmlEmail(String to, String subject, String htmlBody)`
  - Returns a future that always completes normally; send failures are logged, not thrown.
  - Callers may ignore the future (fire-and-forget) or await it for deterministic completion (used in tests).

---

## 4. Database & Storage Changes

This PR introduces **no database or storage changes** — no Flyway migration, no new tables, no schema modification. Outbound email is stateless with respect to the application database; reset-token persistence will arrive with #76.

---

## 5. Security & Validation

- **Configuration & secrets:** SMTP host, port, username, and password are read from environment variables (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`) under `spring.mail.*`. No credentials are committed; `.env.example` documents the keys with empty values.
- **Transport security:** STARTTLS and SMTP auth are configurable (`MAIL_SMTP_STARTTLS`, `MAIL_SMTP_AUTH`) and expected to be enabled against any real provider.
- **Fail-safe default:** `app.mail.enabled` defaults to `false`, so no environment sends mail unless explicitly switched on (`LoggingEmailService` is wired instead of `SmtpEmailService`).
- **Data protection in logs:** Recipient addresses are masked before logging (for example `jane.doe@example.com` becomes `j***@example.com`) so inboxes are not written verbatim to logs. Message bodies are **never** logged — including by the disabled-mode `LoggingEmailService`, which logs only recipient and subject so a dev/test sink cannot leak reset tokens carried in the body.
- **Health endpoint hardening:** `management.health.mail.enabled=false` keeps `MailHealthIndicator`'s SMTP ping out of `/actuator/health`, so a transient or absent SMTP server cannot flip the API container to `DOWN` (the Docker healthcheck gates on that endpoint).

---

## 6. Performance, Reliability & Failure Modes

- **Asynchronous dispatch:** Sending runs on a dedicated `emailTaskExecutor` (core 2, max 5, queue 100) defined in `AsyncConfig`, so request latency is unaffected by SMTP round-trips.
- **Back-pressure:** When the queue is full the executor uses a caller-runs policy, applying natural back-pressure rather than silently dropping mail.
- **Timeouts:** SMTP connection, read, and write timeouts are capped at 5 seconds so a dead host frees the worker thread quickly instead of hanging it.
- **Failure modes & fallbacks:** A `MailException`, `MessagingException`, or encoding error is caught and logged; the `CompletableFuture` still completes normally. Delivery is therefore best-effort by design — a transactional side effect that triggers an email will not be rolled back because the mail could not be sent. An `AsyncUncaughtExceptionHandler` (in `AsyncConfig`) logs any stray exception from a `void`-returning `@Async` method so it is never silently lost.
- **Health isolation:** mail is excluded from the health aggregate (see §5), so SMTP availability never affects liveness/readiness probes or the container healthcheck.

---

## 7. Verification & Testing Evidence

- **Automated Tests Added:**
  - `SmtpEmailServiceTest.java` — verifies the composed HTML `MimeMessage` headers (to, subject, from, content type, body), that a transport failure is swallowed so the caller is unaffected, and the recipient log-masking for normal and malformed input.
  - `LoggingEmailServiceTest.java` — verifies the disabled-mode sink completes without any `JavaMailSender` and sends nothing.
- **Full suite:** `mvn -o test` runs green — `Tests run: 438, Failures: 0, Errors: 0, Skipped: 8` — confirming the conditional bean wiring (`LoggingEmailService` active under the test profile, no `JavaMailSender`-dependent bean required), the mail auto-configuration, and the `@EnableAsync` wiring all boot cleanly alongside the existing context.
- **Local verification (fake SMTP sink):** Start Mailpit, then set `MAIL_ENABLED=true` with `MAIL_HOST=localhost` and `MAIL_PORT=1025`, trigger a send, and the captured message appears in the Mailpit inbox UI at `http://localhost:8025`:
  ```bash
  docker run -d --name mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit
  ```
- **Log Output Evidence (sanitized):**
  ```text
  INFO  c.t.backend.email.SmtpEmailService -- Sent email to j***@example.com [subject="Welcome"]
  ```

---

## 8. Review Response (amjangde, issue #77)

Changes applied from the issue review:

- **[P1] MailHealthIndicator breaking health/Docker healthcheck** — fixed via `management.health.mail.enabled=false`.
- **[P2] Startup failure when `JavaMailSender` is absent** — resolved by the `EmailService` interface with `SmtpEmailService` (`@ConditionalOnProperty(app.mail.enabled=true)`) and a `LoggingEmailService` fallback that needs no sender.
- **[P2] Token/PII in a log-only sink** — `LoggingEmailService` logs only recipient (masked) + subject, never the body.
- **`MailProperties` (`app.mail.*`), bounded executor, and SMTP connect/read/write timeouts** — already present; an `AsyncUncaughtExceptionHandler` was added.
- **Deployment env** — `MAIL_*` variables wired through `docker-compose.yml` and documented in `.env.example`.

Deferred to the password-reset work (#76), where they are first used: the **Thymeleaf** template engine + email templates, and a **GreenMail** end-to-end SMTP integration test (the mocked-`JavaMailSender` unit test already satisfies this PR's acceptance criteria).
