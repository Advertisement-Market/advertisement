# Backend Technical Document: `common.storage` / `ObjectStore` Refactor & ArchUnit Boundary

- **PR Link / Ticket:** [PR #141](https://github.com/Advertisement-Market/advertisement/pull/141)
- **Author:** @vedant
- **Date:** 2026-12-21
- **Module / Route:** `backend/src/main/java/com/theadbasket/backend/common/storage`, `backend/src/main/java/com/theadbasket/backend/owner`, `backend/src/main/java/com/theadbasket/backend/config`, `backend/src/test/java/com/theadbasket/backend/arch`, `backend/pom.xml`, `backend/src/main/resources/application.yml`

---

## 1. Overview & Problem Statement

- **Problem Statement:** `FileStorageService` leaked `java.nio.file.Path` via `resolvePath(String storageKey)`, coupling domain services, scheduled maintenance jobs, and MVC configuration directly to the local filesystem:
  1. **Direct `Path` / `Files` usage outside storage:** `OrphanedMediaCleanupJob`, `OwnerMediaTransactionalService`, `OwnerMediaSyncService`, `OwnerListingController`, and `WebMvcConfig` all imported `java.nio.file.*` or called `resolvePath(...)`.
  2. **Heap buffering risk for large uploads:** Without a streaming `ObjectStore` port, moving to object storage (S3 / GCS / MinIO) risked buffering 50 MB videos and 20 MB documents into memory.
  3. **No architectural guardrail:** Nothing prevented future modules (such as Advertiser or Agency media handling) from introducing new `java.nio.file.*` dependencies outside the storage implementation package.
- **Key Objectives:**
  - Introduce a storage-agnostic `ObjectStore` port (`put`, `get`, `delete`, `deletePrefix`, `list`) backed by `LocalObjectStore` inside `common.storage.local`.
  - Remove `resolvePath(String storageKey)` from `FileStorageService` and migrate all existing callers (`OrphanedMediaCleanupJob`, `OwnerMediaTransactionalService`, `OwnerMediaSyncService`, `OwnerListingController`, `WebMvcConfig`).
  - Stream videos (`<= 50 MB`) and documents (`<= 20 MB`) directly from `MultipartFile.getInputStream()` into `ObjectStore.put(...)` (buffering only re-encoded images `<= 10 MB`).
  - Preserve `UPLOAD_DIR` / `app.storage.upload-dir` backward compatibility, `/api/media/documents/**` public denial, and all cache/security headers.
  - Enforce the `java.nio.file.*` boundary with ArchUnit (`archunit-junit5:1.4.2`, Java 25 compatible).

---

## 2. Architecture & Changed Files

### Storage Layer (`com.theadbasket.backend.common.storage`)
- **New Files:**
  - `backend/src/main/java/com/theadbasket/backend/common/storage/ObjectStore.java`: Storage port defining `put(key, inputStream, contentLength, contentType)`, `get(key)`, `delete(key)`, `deletePrefix(prefix)`, and `list(prefix)` along with `StoredObject` and `StoredObjectSummary`.
  - `backend/src/main/java/com/theadbasket/backend/common/storage/local/LocalObjectStore.java`: Local filesystem implementation — the sole class allowed to perform `java.nio.file.*` operations for uploaded media. Enforces path-traversal rejection, symlink skipping (`LinkOption.NOFOLLOW_LINKS`), empty top-level child directory emission for orphan cleanup, and binds `app.storage.local.root-dir` with fallback to `${app.storage.upload-dir:./uploads}`.
  - `backend/src/main/java/com/theadbasket/backend/common/storage/MediaController.java`: Streams public `/api/media/**` assets from `ObjectStore.get(key)` with `Cache-Control: public, max-age=86400`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: default-src 'none'; sandbox`. Defensively rejects `documents/` and `..` keys alongside `SecurityConfig`.
- **Modified Files:**
  - `backend/src/main/java/com/theadbasket/backend/common/storage/FileStorageService.java`: Removed `Path resolvePath(String)` and added `Optional<ObjectStore.StoredObject> open(String)`.
  - `backend/src/main/java/com/theadbasket/backend/common/storage/LocalFileStorageService.java`: Delegated all I/O to `ObjectStore` while preserving existing Tika MIME detection, dimension checks, EXIF rotation, downscaling, and MP4/document validation. Only re-encoded images (`<= 10 MB`) buffer in `byte[]`; videos and documents stream directly.

### Owner Module & Web Config
- `backend/src/main/java/com/theadbasket/backend/owner/OrphanedMediaCleanupJob.java`: Removed all `java.nio.file.*` imports; refactored `scanRoot(...)` to call `objectStore.list(rootDirName)` and group newest `lastModified` timestamps by numeric ID segment.
- `backend/src/main/java/com/theadbasket/backend/owner/OwnerMediaTransactionalService.java`: Replaced `List<Path>` / `resolvePath` / `Files.deleteIfExists` with `List<String>` storage keys and `fileStorageService.deleteQuietly(key)` inside `afterCommit()`.
- `backend/src/main/java/com/theadbasket/backend/owner/OwnerMediaSyncService.java`: Replaced `Path` in `MediaFileResource` with `InputStream` + `contentLength`, and switched rollback cleanup to `List<String>` storage keys + `fileStorageService.deleteQuietly(key)`.
- `backend/src/main/java/com/theadbasket/backend/owner/OwnerListingController.java`: Streamed private `/raw` documents via `InputStreamResource(media.stream())` with `Content-Length`, `nosniff`, CSP sandbox, and `private, no-store`; removed unused `ErrorCode` and `ResourceNotFoundException` imports.
- `backend/src/main/java/com/theadbasket/backend/config/WebMvcConfig.java`: Removed `java.nio.file.Path/Paths` static resource handler (superseded by `MediaController`) while retaining `MediaSecurityHeadersInterceptor`.
- `backend/src/main/resources/application.yml`: Kept `app.storage.upload-dir: ${UPLOAD_DIR:./uploads}` and wired `app.storage.local.root-dir: ${app.storage.upload-dir:./uploads}`.

### ArchUnit & Test Updates
- `backend/pom.xml`: Added `com.tngtech.archunit:archunit-junit5:1.4.2` (`test` scope) for Java 25 bytecode support.
- `backend/src/test/java/com/theadbasket/backend/arch/StorageArchitectureTest.java`: Enforces zero `java.nio.file.*` dependencies in `owner..`, `advertiser..`, `config..`, and `common.storage..` (excluding `common.storage.local..`).
- `backend/src/test/java/com/theadbasket/backend/common/storage/local/LocalObjectStoreTest.java`: Unit tests for `put`, `get`, `list`, `delete`, `deletePrefix`, missing prefix, and path-traversal/absolute-key rejection.
- `backend/src/test/java/com/theadbasket/backend/owner/OrphanedMediaCleanupJobTest.java`: Switched from mocking `resolvePath` to `new LocalObjectStore(tempRoot.toString())`.
- `backend/src/test/java/com/theadbasket/backend/common/storage/LocalFileStorageServiceTest.java`: Replaced `storageService.resolvePath(...)` with `tempUploadDir.resolve(...)`.
- `backend/src/test/java/com/theadbasket/backend/owner/OwnerMediaSyncIntegrationTest.java`: Autowired `ObjectStore` and passed it to `OrphanedMediaCleanupJob`.

---

## 3. Architecture Diagram

```mermaid
flowchart LR
    subgraph Web ["Web / API Layer"]
        MC["MediaController (/api/media/**)"]
        OLC["OwnerListingController (/raw)"]
    end

    subgraph Services ["Domain & Maintenance Services"]
        OMS["OwnerMediaSyncService"]
        OMT["OwnerMediaTransactionalService"]
        OMJ["OrphanedMediaCleanupJob"]
    end

    subgraph Storage ["common.storage"]
        FSS["FileStorageService (no Path)"]
        LFSS["LocalFileStorageService"]
        OS["ObjectStore Port"]
    end

    subgraph Local ["common.storage.local"]
        LOS["LocalObjectStore (only java.nio.file.*)"]
    end

    MC --> OS
    OLC --> OMS
    OMS --> FSS
    OMT --> FSS
    OMJ --> FSS
    OMJ --> OS
    LFSS -.implements.-> FSS
    LFSS --> OS
    LOS -.implements.-> OS
```

---

## 4. Security & Compatibility Notes

- `SecurityConfig.java` continues to enforce `.requestMatchers("/api/media/documents/**").denyAll()` before public `GET`.
- `MediaController` preserves `Cache-Control: public, max-age=86400`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: default-src 'none'; sandbox`.
- `UPLOAD_DIR` env var and `app.storage.upload-dir` continue working with no breaking deployment changes.
- Owners require no further storage refactor when Advertiser media handling or `S3ObjectStore` is added later (only `OrphanedMediaCleanupJob` will need to check `AdvertiserMediaRepository` or have a sibling advertiser sweep job).

---

## 5. Verification & Testing Evidence

- `mvn -o clean test-compile` ➔ **BUILD SUCCESS** (`195` main + `72` test source files, `0` errors).
- `mvn test -Dtest=StorageArchitectureTest,LocalObjectStoreTest,LocalFileStorageServiceTest,OrphanedMediaCleanupJobTest` ➔ **28 run, 0 failures, 0 errors, 1 skipped** (`BUILD SUCCESS`):
  - `LocalObjectStoreTest`: **3 / 3 passed**
  - `LocalFileStorageServiceTest`: **17 / 17 passed**
  - `OrphanedMediaCleanupJobTest`: **6 / 7 passed, 1 skipped** (Windows symlink test)
  - `StorageArchitectureTest`: **1 / 1 passed** (Java 25 bytecode analyzed cleanly)
