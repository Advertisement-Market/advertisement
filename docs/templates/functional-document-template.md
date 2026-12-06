# Functional Document: [Flow / Module Name]

> **Scope:** Cross-stack (Frontend + Backend) living specification for a user or business flow.  
> **Suggested Location:** `docs/functional/<kebab-case-flow-name>.md`

---

## 1. Document Metadata & Traceability
| Field | Value |
| :--- | :--- |
| **Flow / Module Name** | [e.g., Campaign Tender & Bidding Flow] |
| **Document Owner** | @[github_handle] |
| **Status** | `Draft` / `In Review` / `Approved` / `Deprecated` |
| **Last Verified** | YYYY-MM-DD |
| **Linked Backend Tech Doc** | `[docs/backend/<module>.md](../backend/<module>.md)` |
| **Linked Frontend Tech Doc** | `[docs/frontend/<module>.md](../frontend/<module>.md)` |
| **Related PRs / ADRs** | [#PR_NUMBER], [ADR-NNNN] |

---

## 2. Overview & Business Purpose
- **Problem Statement:** What user or business problem does this flow solve?
- **Business Goals & KPIs:** Measurable outcomes (e.g., conversion rate, time-to-publish, tender completion rate).
- **Summary:** 2–3 sentence plain-language description of what this flow does end-to-end.

---

## 3. Scope
### In-Scope
- [Capability or step explicitly covered by this document]
- [Capability or step explicitly covered by this document]

### Out-of-Scope
- [Explicitly excluded capability — link to its own functional doc if applicable]
- [Future/deferred behavior]

---

## 4. User Personas & Role Permissions
*Define who can initiate, view, edit, approve, or cancel actions in this flow.*

| Action / Capability | Advertiser | Billboard Owner | Agency | Admin | Guest (Unauthenticated) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| [e.g., Create campaign brief] | ✅ | ❌ | ✅ | ✅ | ❌ |
| [e.g., Submit bid / proposal] | ❌ | ❌ | ✅ | ❌ | ❌ |
| [e.g., View public listing] | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 5. Preconditions & Entry Points
- **Authentication / Account State:** [e.g., Authenticated user with verified email and active role]
- **Required Data / Setup:** [e.g., At least one published billboard or active campaign]
- **UI Entry Points:** [e.g., Navigation bar → "Create Campaign", Dashboard CTA]
- **System / Event Triggers:** [e.g., Scheduled cron job, webhook, or user action]

---

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram
```mermaid
flowchart TD
    A[Actor initiates flow] --> B{Precondition / Validation met?}
    B -- No --> C[Display validation error / block action]
    B -- Yes --> D[Execute primary step]
    D --> E{Secondary decision / approval?}
    E -- Approved --> F[Transition to Completed state & notify]
    E -- Rejected --> G[Transition to Rejected state & notify]
```

### 6.2 Step-by-Step Happy Path
1. **[Step Name]:** [Actor] does [action] → System responds with [outcome].
2. **[Step Name]:** [Actor] submits [input] → System validates [rules], persists [state], and triggers [notification/redirect].

### 6.3 Business Rules
| Rule ID | Description | Enforcement Layer |
| :--- | :--- | :--- |
| `BR-01` | [e.g., Campaign budget must be >= minimum threshold] | Frontend + Backend |
| `BR-02` | [e.g., Only one active tender per campaign at a time] | Backend |
| `BR-03` | [e.g., Expired bids cannot be accepted] | Backend |

---

## 7. Functionalities Built & Feature Matrix
*Detailed inventory of implemented capabilities across UI, API, and background processing.*

| Feature ID | Functionality | Description | UI / Channel | Status |
| :--- | :--- | :--- | :--- | :--- |
| `FN-01` | [e.g., Draft Auto-Save] | [Saves form progress locally/server-side] | Web UI | `Live` |
| `FN-02` | [e.g., Email Notification] | [Sends confirmation email on submission] | Email / Async | `Live` |
| `FN-03` | [e.g., Status Filtering] | [Filter list by status, date range, city] | Web UI + API | `Live` |

---

## 8. Edge Cases, Validations & Error Handling
| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| :--- | :--- | :--- | :--- |
| **Invalid / Missing Input** | [e.g., End date before start date] | Block submission, highlight field | `"End date must be after start date."` |
| **Unauthorized Access** | [e.g., User accesses another org's resource] | Return `403`, redirect or show error | `"You do not have permission to perform this action."` |
| **Concurrency / State Conflict** | [e.g., Two users accept the same bid] | First succeeds, second gets `409 Conflict` | `"This item was already updated. Please refresh."` |
| **External Service Failure** | [e.g., Payment/OAuth/Storage unavailable] | Graceful fallback or retryable error | `"Service temporarily unavailable. Please try again."` |

---

## 9. Acceptance Criteria
*Written in testable `Given / When / Then` format, mapped to Business Rules (`BR-*`) or Functionalities (`FN-*`).*

- **AC-01 (`BR-01`, `FN-01`):**
  - **Given** an authenticated Advertiser on the Campaign Creation page
  - **When** they enter valid campaign details and click "Publish"
  - **Then** the campaign is saved with status `OPEN`, a confirmation toast is shown, and the user is redirected to the campaign detail page.

- **AC-02 (`BR-02`):**
  - **Given** a campaign already in `CLOSED` state
  - **When** an Agency attempts to submit a new proposal
  - **Then** the system rejects the request and displays `"This campaign is no longer accepting proposals."`

---

## 10. Test Cases & Traceability Matrix
| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-01` | `AC-01` | Happy path creation | E2E / Integration | 1. Login as Advertiser<br/>2. Fill form<br/>3. Submit | `201 Created`, status `OPEN`, visible in list | `Pass` / `Pending` |
| `TC-02` | `AC-02` | Submit on closed item | Integration | 1. Send POST to closed resource | `409 Conflict` or `400`, no DB mutation | `Pass` / `Pending` |
| `TC-03` | `BR-01` | Boundary validation | Unit | 1. Pass min-1 and min values | Min-1 rejected, min accepted | `Pass` / `Pending` |

---

## 11. Dependencies & Assumptions
- **Upstream Flows:** [Flows that must complete before this flow can start]
- **Downstream Flows:** [Flows triggered or unlocked by this flow]
- **External Integrations:** [e.g., Google OAuth, Payment Gateway, S3/Local Storage, SMTP]
- **Assumptions:** [Key business or operational assumptions]

---

## 12. Glossary *(Optional)*
| Term | Definition |
| :--- | :--- |
| **[Domain Term]** | [Clear definition in the context of The AdBasket] |
