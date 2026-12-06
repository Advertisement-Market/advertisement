# Backend Technical Document: [Module / Package Name]

> **Scope:** Living technical specification for a backend module or package (`com.theadbasket.backend.<module>`).  
> **Suggested Location:** `docs/backend/<kebab-case-module-name>.md`

---

## 1. Document Metadata & Source Map
| Field | Value |
| :--- | :--- |
| **Module / Package** | `backend/src/main/java/com/theadbasket/backend/[subpackage]` |
| **Owner** | @[github_handle] |
| **Status** | `Active` / `Draft` / `Deprecated` |
| **Last Verified** | YYYY-MM-DD (Commit: `<short-sha>`) |
| **Linked Functional Doc** | `[docs/functional/<flow>.md](../functional/<flow>.md)` |
| **Related ADRs / PRs** | [ADR-NNNN], [#PR_NUMBER] |

---

## 2. Purpose & Ownership Boundaries
- **Owns:** [Core domain responsibilities, entities, and APIs managed by this module]
- **Does NOT Own:** [Explicit boundaries — responsibilities delegated to other modules]

---

## 3. Architecture & Component Interaction
*Show how requests, scheduled jobs, or events flow through Controller → Service → Repository → DB / External Clients.*

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Controller as [Module]Controller
    participant Service as [Module]Service
    participant Repo as [Module]Repository
    database DB as PostgreSQL

    Client->>Controller: HTTP Request
    Controller->>Service: Validate & invoke domain logic
    Service->>Repo: Query / Persist
    Repo->>DB: SQL
    DB-->>Repo: Result
    Repo-->>Service: Entity / Projection
    Service-->>Controller: Response DTO
    Controller-->>Client: HTTP 200 / 201
```

---

## 4. Key Classes & Responsibilities
| Class / Interface | Layer | Responsibility | Notes / Key Methods |
| :--- | :--- | :--- | :--- |
| `[Module]Controller` | Web / API | HTTP routing, request binding, status mapping | `create()`, `getById()`, `list()` |
| `[Module]Service` | Domain / Service | Business logic, transactions, authorization checks | `@Transactional` boundaries |
| `[Module]Repository` | Persistence | Spring Data JPA queries & custom JPQL/native SQL | `findBy...()` |
| `[Module]Mapper` | Mapping | Entity ↔ DTO conversion | Static/MapStruct helpers |

---

## 5. Configuration, Environment Variables & Constants
*Document all tunable variables, Spring properties, feature flags, and module constants.*

| Name / Property | Type | Default | Source (`application.yml` / Env / Class) | Purpose & Impact |
| :--- | :--- | :--- | :--- | :--- |
| `APP_[VAR_NAME]` | `String` / `int` | `[default]` | `.env` / `application.yml` | [What it controls] |
| `MAX_[CONSTANT]` | `int` | `[value]` | `[ClassName.java]` | [Limit / threshold enforced] |

---

## 6. Public Contracts & Interfaces

### 6.1 REST Endpoints
#### `[METHOD] /api/v1/[path]`
- **Purpose:** [Brief description]
- **Auth & Roles:** `@PreAuthorize("...")` / `PermitAll`
- **Path / Query Params:**
  - `paramName` (`type`, required/optional): [Description & constraints]
- **Request Body (`[RequestDto]`):**
  ```json
  {
    "field": "value"
  }
  ```
- **Success Response (`200 OK` / `201 Created` — `[ResponseDto]`):**
  ```json
  {
    "success": true,
    "data": {}
  }
  ```
- **Error Responses:** `400 Bad Request` (validation), `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`

### 6.2 Internal Service Contracts / Events *(If Applicable)*
- **Public Service Methods Called by Other Modules:** `ServiceName.methodName(args) -> ReturnType`
- **Events / Scheduled Jobs:** [Spring `@Scheduled` cron expressions or async event listeners]

---

## 7. Data Model & Persistence
- **Tables Owned:** `[table_name]`
- **Flyway Migrations:** `V<version>__<description>.sql`
- **Key Columns, Constraints & Indexes:**
  - `id` (`UUID` / `BIGSERIAL` PK)
  - Unique constraints / foreign keys / composite indexes and why they exist
- **Caching / TTL:** [In-memory/Redis cache keys, eviction rules, or `None`]

---

## 8. State & Lifecycle Management
*(Include a Mermaid `stateDiagram-v2` if entities have status transitions.)*

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> OPEN : publish()
    OPEN --> CLOSED : close() / expire()
    CLOSED --> [*]
```

- **Transaction Boundaries:** [Where `@Transactional` is applied and propagation/isolation if non-default]
- **Concurrency & Idempotency:** [Optimistic locking `@Version`, unique constraints, idempotency keys, or row locks]

---

## 9. Security, Authorization & Validation
- **Authentication:** [JWT Bearer / Cookie / Public]
- **Authorization:** [Role checks, ownership/tenant checks in service layer]
- **Input Validation:** [Bean Validation annotations `@NotBlank`, `@Valid`, custom validators]
- **Sensitive Data / PII:** [Fields masked in logs, encrypted at rest, or excluded from DTOs]

---

## 10. Error Handling & Observability
- **Custom Exceptions:** `[ExceptionName]` → mapped to HTTP `[status]` via `GlobalExceptionHandler`
- **Logging:** [Key structured log events at `INFO` / `WARN` / `ERROR`; confirm no secrets/tokens logged]
- **Metrics / Health Checks:** [Custom counters, timers, or Actuator indicators if any]

---

## 11. Dependencies
- **Internal Modules:** [Other `com.theadbasket.backend.*` packages this module depends on]
- **External Services / Libraries:** [Third-party APIs, SDKs, or specialized libraries]

---

## 12. Known Limitations, Trade-offs & Technical Debt
- **Limitations:** [e.g., Max file size, single-region assumption, synchronous third-party call]
- **Design Trade-offs:** [Why approach X was chosen over Y]
- **Technical Debt / Future Work:** [Known shortcuts or scaling improvements needed later]

---

## 13. Local Testing & Verification
- **Test Suites:** `backend/src/test/java/com/theadbasket/backend/[subpackage]/...`
- **Run Command:**
  ```bash
  cd backend && ./mvnw test -Dtest="*[Module]*"
  ```
- **Test Setup Notes:** [H2 vs Testcontainers PostgreSQL, mocked external clients]
