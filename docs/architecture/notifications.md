# Notifications Platform & Event Architecture

> Living reference for **The AdBasket** in-app notification system across Owner, Advertiser, Registration, and Dev Review flows.

---

## 1. Core Components

- **Backend (`com.theadbasket.backend.notification`):**
  - `Notification` entity (`notifications` table from `V5__create_notifications.sql`)
  - `NotificationCategory`: `QUOTE_REQUEST`, `LISTING_VIEW`, `TENDER_MATCH`, `PAYMENT_RECEIVED`, `ONBOARDING`, `SYSTEM`
  - `NotificationTone`: `TEAL`, `INDIGO`, `GOLD`, `GREEN`, `ROSE`
  - `NotificationService`:
    - `getNotificationsForUser(Long userId)` → returns top 50 notifications **plus** authoritative `unreadCount` from DB (`countByUserIdAndIsReadFalse`).
    - `markAsRead(Long id, Long userId)` → ownership-scoped (`404 NOTIFICATION_NOT_FOUND` if absent or not owned).
    - `markAllAsRead(Long userId)` → idempotent.
    - `createNotification(user, title, message, category, tone, targetUrl)`.
  - `NotificationController`:
    - `GET /api/notifications`
    - `PATCH /api/notifications/{id}/read` → `204 No Content`
    - `POST /api/notifications/read-all` → `204 No Content`
- **Frontend:**
  - `frontend/src/features/notification/notificationApi.js` (accepts optional Axios `config`, e.g. `{ signal }`)
  - `frontend/src/features/notification/formatTimeAgo.js` (shared relative time formatter)
  - Dashboard Topbar bell in `OwnerDashboard.jsx` and `AdvertiserDashboard.jsx`

---

## 2. Currently Emitted Events

| Trigger | Emitter | Listener / Pattern | Category | Tone | Target URL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Owner registration** | `OwnerRegistrationService` | Direct call | `ONBOARDING` | `TEAL` | `/owners/dashboard?tab=listings` |
| **Owner listing submit** | `OwnerListingService` | Direct call | `ONBOARDING` | `TEAL` | `/owners/dashboard?tab=listings` |
| **Advertiser registration** | `AdvertiserRegistrationService` → `AdvertiserRegisteredEvent` | `AdvertiserWelcomeNotificationListener` (`AFTER_COMMIT` + `REQUIRES_NEW`) | `ONBOARDING` | `INDIGO` | `/advertisers/dashboard?tab=campaigns` |
| **Campaign submitted for review** *(create, draft submit, scheduled edit)* | `CampaignBriefService` → `CampaignStatusChangedEvent` | `CampaignNotificationListener` (`AFTER_COMMIT` + `REQUIRES_NEW`) | `SYSTEM` | `INDIGO` | `/advertisers/dashboard?tab=campaigns` |
| **Campaign cancelled** | `CampaignBriefService` → `CampaignStatusChangedEvent` | `CampaignNotificationListener` (`AFTER_COMMIT` + `REQUIRES_NEW`) | `SYSTEM` | `ROSE` | `/advertisers/dashboard?tab=campaigns` |
| **Campaign status changed via `/dev/review`** | `DevReviewController` → `CampaignStatusChangedEvent` | `CampaignNotificationListener` (`AFTER_COMMIT` + `REQUIRES_NEW`) | `SYSTEM` | `GREEN` (`ACTIVE`/`COMPLETED`), `TEAL` (`SCHEDULED`), `ROSE` (`CANCELLED`), `GOLD` (`DRAFT`) | `/advertisers/dashboard?tab=campaigns` |

---

## 3. Rules & Guardrails for New Notifications

### Never Let a Notification Break the Caller
Publish a domain event inside your `@Transactional` service and handle it with:

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
@Transactional(propagation = Propagation.REQUIRES_NEW)
public void onSomeEvent(SomeEvent event) {
    try {
        notificationService.createNotification(...);
    } catch (Exception ex) {
        log.error("Failed to create notification for userId={}: {}", event.userId(), ex.getMessage());
    }
}
```

- **Why `AFTER_COMMIT` + `REQUIRES_NEW`:** Catching an exception inside the caller's transaction can still leave that transaction rollback-only.
- **Why `try/catch`:** Depending on Spring's listener dispatch behavior, an uncaught exception in an `AFTER_COMMIT` listener can still bubble up to the HTTP response even though the primary transaction already committed.
- **Testing note:** `@Transactional` tests that roll back never fire `AFTER_COMMIT` listeners. Use a non-`@Transactional` `@SpringBootTest` with explicit `@AfterEach` cleanup (see `AdvertiserWelcomeNotificationIntegrationTest.java`), and add a failure-path test forcing `NotificationService` to throw.

### Column Limits & Content Safety
- `title`: max `150` chars
- `message`: max **`500`** chars — always truncate interpolated user text (e.g. campaign brief titles) before calling `createNotification`.
- `target_url`: max `255` chars
- Never include PII (emails, phone numbers, GST/PAN) in log statements for notifications.
- Titles and messages are stored as plain text and auto-escaped by React JSX. If notifications are later sent via HTML emails, apply contextual escaping at render time.

### Frontend Rules
- Always display the backend's **`unreadCount`** — never derive it from the length of the fetched page (`notifications` is capped at the top 50).
- Refetch notifications on dropdown open so recent actions appear without a full page reload.
- Ensure every `NotificationTone` (`teal`, `indigo`, `gold`, `green`, `rose`) has a matching `.nd-dot.<tone>` CSS rule in each dashboard stylesheet.
- Navigate in-page via `onNav(tab)` when `targetUrl` targets a tab on the current dashboard.

---

## 4. Related PR Docs
- [PR-27](../prs/PR-27-generic-notifications-platform.md) — Generic notifications platform (`V5`)
- [PR-151](../prs/PR-151-advertiser-overview-notifications-and-ui-parity.md) — Advertiser live Topbar notifications, welcome notification, and campaign lifecycle events
