# Functional Document: Billboard Media and Legal Document Uploads

## 1. Document Metadata & Traceability

| Field | Value |
| --- | --- |
| Flow / Module Name | Billboard Media and Legal Document Uploads |
| Document Owner | Unassigned |
| Status | `Draft` |
| Last Verified | 2027-01-02 (static source review) |
| Source revision | `4b7f83a` |
| Linked Frontend Technical Doc | [Billboard Media and Legal Document Uploads](../frontend/billboard-media-frontend.md) |
| Linked Backend Technical Doc | [Billboard Media and Legal Document Uploads](../backend/billboard-media-backend.md) |
| Related PRs / ADRs | [#39](../prs/PR-39-owner-billboard-media-pipeline.md) · [#48](../prs/PR-48-in-form-cover-photo-selection-media-previews-lightbox.md) · [#65](../prs/PR-65-owner-legal-document-upload-pipeline.md) · [#78](../prs/PR-78-fix-legal-docs-cleanup-reorder-and-media-sync-batching.md) |

## 2. Overview & Business Purpose

An advertiser needs to see the billboard. An ownership deed may identify the owner and must follow a different access path. AdBasket groups both kinds of files under a listing and separates gallery assets from private documents.

## 3. Scope

### In-Scope

File selection during registration, gallery edits after registration, cover selection, minimum photos, staged removal, upload recovery and the distinction between stored documents and verification.

### Out-of-Scope

Legal assessment of ownership, automatic approval, document expiry tracking and advertiser campaign uploads.

## 4. User Personas & Role Permissions

| Action / Capability | Advertiser | Billboard Owner | Agency | Admin | Guest |
| --- | --- | --- | --- | --- | --- |
| Change gallery through owner APIs | No | Own listing | No | No | No |
| Read a private file through the owner route | No | Own listing | No | No | No |
| Open a valid public gallery URL | Yes | Yes | Yes | Yes | Yes |

An applicant can select files before registration completes. Uploads require a saved listing and owner session.

## 5. Preconditions & Entry Points

- **First listing.** At `/owners/register` choose gallery files in step 5, legal files in step 6 and check the summary in step 7.
- **Additional listing or later edit.** Open the [listing wizard](billboard-listing-and-pricing.md). Its third step provides gallery controls. It has no equivalent ownership or approval upload fields.

## 6. Functional Flows & Business Rules

### 6.1 End-to-End Flow Diagram

```mermaid
flowchart TD
    A["Select gallery files"] --> B{"Registering an owner?"}
    B -->|Yes| C["Optionally add private documents"]
    B -->|No| D["Review gallery changes"]
    C --> E["Save account and first listing"]
    D --> F["Save new or edited listing"]
    E --> G["Upload files in batches"]
    F --> G
    G --> H{"All batches saved?"}
    H -->|No| I["Check saved progress and correct files"]
    I --> G
    H -->|Yes| J["Continue according to listing status"]
```

### 6.2 Step-by-Step Happy Path

1. For submission, select two clear daylight photos and choose a cover. Add night, surrounding-area or video views as needed.
2. During registration, attach ownership and approval evidence if available. Check the filenames on Review & Submit.
3. Complete the form. The app saves the listing before transferring files. For an edit, removing a saved item stages a change that can be undone before saving.
4. Return to My Listings to check the cover and status. The [review flow](listing-submission-and-moderation.md) determines whether a separate submission is needed.

### 6.3 Business Rules

| Rule ID | Description | Enforcement Layer |
| --- | --- | --- |
| BR-01 | A draft can have fewer than two daylight photos. Submission requires two on the same billboard. Active and pending listings must retain at least two. | UI and backend |
| BR-02 | Only a daylight photo can be the cover. A remaining daylight photo can replace a removed cover. | UI and backend |
| BR-03 | Legal files use a private owner route. They do not count towards daylight photos. | Backend |
| BR-04 | Adding or deleting a file on an active listing returns it to Pending Approval. Changing the cover or display order alone keeps it active. | Backend |

**Replacement example.** With exactly two daylight photos on a live listing, select a replacement before saving a removal. Saving the removal alone would leave one and fail.

## 7. Functionalities Built & Feature Matrix

| Feature ID | Functionality | Description | UI / Channel | Status |
| --- | --- | --- | --- | --- |
| FN-01 | Daylight | Up to 10 JPEG or PNG files, 10 MB each | Registration and editor | Implemented |
| FN-02 | Night and surroundings | Up to 5 per category, JPEG or PNG, 10 MB each | Registration and editor | Implemented |
| FN-03 | Video | One MP4 or MOV, up to 50 MB | Registration and editor | Implemented |
| FN-04 | Ownership and approval | One PDF, JPEG or PNG per category, 20 MB each | Registration | Implemented |
| FN-05 | Resume upload | Retry remaining work after a recoverable registration upload failure | Registration result | Implemented |

## 8. Edge Cases, Validations & Error Handling

| Scenario | Trigger Condition | Expected System Behavior | User-Facing Message |
| --- | --- | --- | --- |
| Unsupported file | Empty, incompatible or over limit | Select a replacement | File-specific validation feedback |
| Partial registration | Account created, media failed | Keep the account and retry remaining files where offered | “Finish Uploading Photos” for recoverable failure |
| Upload succeeded, submit failed | Review request fails after registration | Use My Listings to submit again | Saved photos and failed review warning |
| Cover failed | Existing cover change fails after media save | Check the gallery before retrying | Retry setting the cover |
| Private file unavailable | Public path or wrong owner | File contents are withheld | Resource unavailable |

## 9. Acceptance Criteria

- **AC-01** A cover can be selected from daylight photos. Removing that cover leaves a valid replacement when another daylight photo survives.
- **AC-02** A private document can be opened by its owner and cannot be served through the public path.
- **AC-03** A recoverable retry preserves completed uploads. Oversized files require correction.
- **AC-04** An active listing keeps its status after a cover-only change and returns to review after an actual addition.

## 10. Test Cases & Traceability Matrix

| Test ID | Linked AC / BR | Scenario | Test Type | Steps | Expected Result | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-01 | AC-01, BR-01 | Remove cover | UI | Remove the cover from three day photos and save | Two remain with one cover | Pending |
| TC-02 | AC-02 | Privacy | Integration | Use a fixture document with owner and public paths | Only owner route returns bytes | Pending |
| TC-03 | AC-03 | Retry | Mocked UI | Fail batch two and resume | Earlier files appear once | Pending |
| TC-04 | AC-04 | Review | Integration | Switch cover, then add a night photo | Active, then Pending Approval | Pending |

## 11. Dependencies & Assumptions

Gallery access and listing discovery are separate. A public file URL is not evidence of listing approval. Registration retry state lives in the open page. Reopening the wizard may require selecting local files again.

## 12. Glossary *(Optional)*

| Term | Definition |
| --- | --- |
| Staged removal | A saved file marked for removal on the next successful update |
| Cover | The daylight image used as the listing thumbnail |
| Batch | A group of files saved in one upload request |
