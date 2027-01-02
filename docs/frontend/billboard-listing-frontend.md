# Frontend Technical Document: Billboard Listing Creation, Editing and Pricing

## 1. Document Metadata & Source Map

| Field | Value |
| --- | --- |
| Module / Feature | [NewBillboardListing](../../frontend/src/pages/NewBillboardListing/NewBillboardListing.jsx) · Details and rate card |
| Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Functional Doc | [Billboard Listing Creation, Editing and Pricing](../functional/billboard-listing-and-pricing.md) |
| Linked Backend Technical Doc | [Billboard Listing Creation, Editing and Pricing](../backend/billboard-listing-backend.md) |
| Related ADRs / PRs | [#32](../prs/PR-32-full-page-owner-billboard-listing-wizard.md) · [#37](../prs/PR-37-unify-billboard-listing-form-and-edit-flow.md) · [#66](../prs/PR-66-billboard-pricing-packages-persistence.md) · [#117](../prs/PR-117-dimension-range-validation-and-owner-dashboard-overview-cleanup.md) |

## 2. Purpose & Ownership Boundaries

The page uses the registration components for a three-step owner wizard. Its inline `onSubmit` coordinates the saved ID, media, availability and review. The exported `createSubmitHandler` covers the simpler metadata request and cannot explain the full page flow.

## 3. Routes & Architecture

### 3.1 Routes Owned

| Path | Page Component | Auth / Role Guard | Description |
| --- | --- | --- | --- |
| `/owners/listings/new` | NewBillboardListing | OWNER | Start with a one-month minimum |
| `/owners/listings/:id/edit` | NewBillboardListing | OWNER | Seed from router state when present and request the saved listing |

[AppRoutes](../../frontend/src/router/AppRoutes.jsx) protects both routes. Cancel and the success link lead to `/owners/dashboard?tab=listings`.

### 3.2 Component Hierarchy

```mermaid
flowchart TD
    A["NewBillboardListing"] --> B["RegisterProvider"]
    B --> C["RegisterShell and WizardBody"]
    C --> D{"Current step"}
    D -->|1| E["ListingStep1 and PIN lookup"]
    D -->|2| F["ListingStep2"]
    F --> G["PricingTable and MinBookingInput"]
    F --> H["AvailabilityCalendar"]
    D -->|3| I["ListingStep3 and save controls"]
    C --> J["EditAvailabilityHydrator"]
```

## 4. Key Components, Hooks & Utilities

| File / Symbol | Type | Responsibility | Key Props / Parameters |
| --- | --- | --- | --- |
| [RegisterProvider](../../frontend/src/features/register/RegisterProvider.jsx) | Context | Holds data and step, tracks invalid inputs and serialises submits | `initialData`, `validate`, `validateSubmit`, `onSubmit` |
| [steps.jsx](../../frontend/src/pages/NewBillboardListing/steps.jsx) | Views | Details, pricing, dates and upload controls | `useRegister()` |
| [PricingTable](../../frontend/src/pages/OwnerRegister/calendar.jsx) | Shared widget | Base rate, additional offers and per-row errors | `f_pricingPackages` and booking fields |
| [registrationMappers.js](../../frontend/src/features/auth/registrationMappers.js) | Mappers | Form to POST or PATCH and DTO to edit form | `mapBillboardListing`, `mapFormDataToPatchPayload`, `mapListingToFormData` |
| [pricingPackageDefaults.js](../../frontend/src/features/auth/pricingPackageDefaults.js) | Helpers | Suggest tiers and validate normalised durations and rates | `buildDefaultPackages`, `validatePricingPackages` |

## 5. Configuration, Environment Variables & Constants

| Name | Type | Default | Source | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | String | Empty | [apiClient](../../frontend/src/lib/apiClient.js) | Backend base |
| `MAX_PRICING_PACKAGES` | Number | 10 | Pricing helpers | Row cap |
| `MAX_DURATION_BY_UNIT` | Map | 100 years, 1,000 otherwise | Pricing helpers | Unit-specific ceiling |
| `import.meta.env.DEV` | Boolean | Build dependent | Page | Allows a matching sample when edit fetch fails without navigation state |

## 6. Contracts & Interfaces

### 6.1 Component Props & Context Contracts

The provider key is the route ID or `new`. `WizardBody` selects the current step. `validate` gates steps 1 and 2. Final validation allows new listings to save as drafts and checks surviving day photos on edits when required. `RegisterProvider` also checks tracked invalid numeric input before calling the handler.

### 6.2 API Endpoints Consumed

| Endpoint | Client Function | Purpose | Request / Response Shape Notes |
| --- | --- | --- | --- |
| `GET /api/owner/listings/{id}` | getListing | Edit load | Abort signal, returns listing DTO |
| `POST /api/owner/listings` | createListing | Create draft | Flat site and pricing fields, optional blockedRanges, returns ID in DTO |
| `PATCH /api/owner/listings/{id}` | updateListing | Save edit | Populated form fields and any serialised offers |
| `GET /api/owner/listings/{id}/availability` | getListingAvailability | Load saved dates | Blocks, ETag, server day |
| `PUT /api/owner/listings/{id}/availability` | syncListingAvailability | Edit dates | Ranges and If-Match when ETag is available |

See [ownerListingApi](../../frontend/src/features/owner/ownerListingApi.js), [availabilityApi](../../frontend/src/features/availability/availabilityApi.js), [upload sequence](billboard-media-frontend.md) and [review actions](listing-moderation-frontend.md).

## 7. State Management, Data Flow & Form Validation

1. Details validate names, PIN, dimensions and conditional Other descriptions. [usePincode](../../frontend/src/features/register/usePincode.js) uses [pincodeLookup](../../frontend/src/features/auth/pincodeLookup.js) to populate address choices. Check the mapped payload before assuming a map interaction saved coordinates.
2. Pricing validates a daily ₹100–₹10,000,000, up to two decimals, an integer booking duration and a discount note up to 500 characters. Default rows suggest one base and two longer durations. Untouched promotions are omitted. A blank base rate serialises as null. Configured rates are totals.
3. Edit mapping restores persisted rates as strings. A blank ground height sends `clearGroundHeight: true`. Blank optional text can clear values. The availability hydrator avoids replacing locally changed blocks and retains booked and held dates separately.
4. Create stores the returned ID in `createdListingIdRef` before uploads. Edit sends PATCH first, then media, any cover change, changed and loaded availability, and any required review call.

## 8. UI States, Error Handling & Resilience

| State | Trigger | UI Behavior |
| --- | --- | --- |
| Loading | Edit without state | “Loading billboard details...” |
| Missing or invalid | Non-numeric ID or unavailable data | Redirect to owner dashboard when no fallback exists |
| Cancelled | Edit effect cleaned up | Abort request and ignore late results |
| Invalid input | Field or mapping failure | Show feedback and keep the wizard available |
| Partial success | A later call fails after POST or PATCH | Earlier save can persist. Check My Listings before starting another create. |

## 9. Security, Accessibility & Performance

The API enforces ownership. Shared controls provide field feedback. The PIN helper cancels stale lookups. Pricing rows use labelled controls and memoised validation. Submission refs guard repeat clicks while work is in flight.

## 10. Dependencies

React Router supplies ID, state and navigation. The shared register context drives steps. Axios and the auth client handle transport and eligible session renewal. Authentication failures propagate to the form.

## 11. Known Limitations, Trade-offs & Technical Debt

The provider seeds state with `useState(initialData)`. A later response changing the same route’s initial props does not guarantee a full form reset. On create retry with an existing ID, the handler skips POST and does not PATCH newly edited metadata. Reloading loses that in-memory ID.

## 12. Local Testing & Verification

Run from `frontend/`.

```sh
npm test -- src/pages/NewBillboardListing/NewBillboardListing.test.jsx src/features/auth/registrationMappers.test.js src/features/auth/pricingPackageDefaults.test.js
```

[Wizard tests](../../frontend/src/pages/NewBillboardListing/NewBillboardListing.test.jsx) cover edit loading, cancellation, pricing hydration, PIN, duration bounds and availability. [Mapper tests](../../frontend/src/features/auth/registrationMappers.test.js) cover blocked ranges, blank base rates and optional rows. [Default tier tests](../../frontend/src/features/auth/pricingPackageDefaults.test.js) check duration conversions and suggested offers. The wizard tests mock requests. Full suite execution is pending.
