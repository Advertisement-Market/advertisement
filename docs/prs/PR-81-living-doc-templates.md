# PR-81: Living Functional & Technical Document Templates

- **PR Link:** [#81](https://github.com/Advertisement-Market/advertisement/pull/81)
- **Author:** @amjangde
- **Date:** 2026-12-06
- **Scope:** `docs/templates/`, `docs/README.md`

---

## 1. Overview & Purpose
Adds three reusable living-documentation templates so the team can standardize module-level technical documentation and flow-level functional documentation across **The AdBasket**, complementing the existing PR-scoped templates and ADRs.

---

## 2. Templates Added

| Template | Scope & Granularity | Target Location for Generated Docs | Link |
| :--- | :--- | :--- | :--- |
| **Functional Document Template** | Cross-stack, flow-wise | `docs/functional/<flow>.md` | [functional-document-template.md](../templates/functional-document-template.md) |
| **Backend Technical Document Template** | Spring Boot, module/package-wise | `docs/backend/<module>.md` | [backend-technical-document-template.md](../templates/backend-technical-document-template.md) |
| **Frontend Technical Document Template** | React SPA, feature/module-wise | `docs/frontend/<module>.md` | [frontend-technical-document-template.md](../templates/frontend-technical-document-template.md) |

- Updated [docs/README.md](../README.md) to index the new templates in the directory tree and quick-start guide.

---

## 3. Key Sections Covered
- **Functional Template:** Business purpose & KPIs, in-scope/out-of-scope boundaries, persona/role permission matrix, preconditions, Mermaid flow diagram, numbered business rules (`BR-*`), functionalities built (`FN-*`), edge cases/error handling, `Given / When / Then` acceptance criteria (`AC-*`), test case traceability matrix (`TC-*`), dependencies, and glossary.
- **Backend Technical Template:** Ownership boundaries, Mermaid sequence diagram, key classes/methods, env vars & constants, REST/internal contracts, PostgreSQL/Flyway data model & caching, state transitions & concurrency/idempotency, security/auth/validation, error handling & observability, dependencies, limitations/tech debt, and local `./mvnw test` verification.
- **Frontend Technical Template:** Ownership boundaries, routes & Mermaid component hierarchy, key components/hooks, Vite env vars/constants/storage keys, component props/context & API contracts, state management & form validation, UI state matrix (loading/empty/error/401-403), security/a11y/performance, dependencies, limitations/tech debt, and local `npm test` / `lint` / `build` verification.

---

## 4. Verification
- Verified all documentation files locally using `.github/scripts/validate-doc-content.py`.
- No application code (`backend/` or `frontend/`) was modified.
