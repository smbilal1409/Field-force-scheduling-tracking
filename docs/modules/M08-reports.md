# M08 – Job reports: notes, photos, signature

**Owner:** Member D · **Covers brief items:**
- JobReport entity ("notes recorded on site, one or more photos, and a customer signature image")
- "Record the report: notes, at least one photo, and a customer signature captured on screen"
- "Report submission with photo upload and the signature image"

## What it does
- **Field report page (phone), in 3 steps:**
  1. notes
  2. photos: **Take photo** opens the camera; **Gallery** picks from the phone. Up to 5, with thumbnails and remove buttons, and each photo is shrunk on the phone before upload.
  3. customer name, plus a **signature drawn with a finger**
- **One button, "Send report & complete job",** uploads everything with a progress bar and completes the job in the same request.
- **Office:** the job detail panel shows the report: who submitted it and when, the notes, the photos (tap to enlarge) and the signature.
- Files are stored on disk (the Docker `uploads` volume) and **served only to authorised users**, never as public files.

## Files
**Backend**
| File | Purpose |
|---|---|
| `Core/Entities/JobReport.cs` | Report, photos, `StoredFileInfo` (file + job + assignee, for authorisation) |
| `Core/Dtos/ReportDtos.cs` | `JobReportDto` (photo and signature URLs), `UploadedFile` (no ASP.NET types in Core), `SubmitReportCommand` |
| `Core/Interfaces/IReportRepository.cs` | Report repository plus `IFileStorage` (disk today; S3/Azure Blob later without touching Core) |
| `Core/Services/ReportService.cs` | Validation (count, size, **magic-byte type check**), ownership, state, idempotency, file-then-DB with cleanup, file authorisation |
| `Infrastructure/Storage/LocalFileStorage.cs` | Random file names, path-traversal guard |
| `Infrastructure/Repositories/ReportRepository.cs` | Insert report + photos in the caller's transaction; file lookups joined to the job |
| `Api/Controllers/ReportsController.cs` | `GET/POST /api/jobs/{id}/report` (multipart, 45 MB limit), `GET /api/files/photos/{id}`, `GET /api/files/signatures/{reportId}` |
| `appsettings.json` | `Storage:UploadsPath` (`uploads`, or `/app/uploads` in Docker) |
| `tests/.../ReportServiceTests.cs` | 11 tests |

**Frontend**
| File | Purpose |
|---|---|
| `features/field/report/report.page.ts` | Report page, upload with progress, one submission id per visit |
| `shared/ui/signature-pad/signature-pad.ts` | Hand-written canvas signature pad (pointer events, HiDPI, curve smoothing) |
| `core/util/image.ts` | `downscaleImage()`: longest side 1600px, JPEG 80%, EXIF stripped |
| `shared/ui/auth-image/auth-image.ts` | `<img [appAuthSrc]>`: downloads protected images with the bearer token as blob: URLs |
| `features/office/jobs/job-detail.dialog.ts` | Report section in the panel |

## Request flow: "Send report & complete job"
1. The phone checks: at least 1 photo and a signature (otherwise the messages appear under those steps).
2. A `FormData` is built: `clientSubmissionId` (created once per visit), `complete=true`, notes, signer name, `photos` (shrunk JPEG blobs) and `signature` (a PNG from the canvas). It's POSTed with `reportProgress: true`, so a progress bar shows.
3. `ReportsController` turns the `IFormFile`s into `UploadedFile`s, so Core never depends on ASP.NET.
4. `ReportService.SubmitAsync`:
   1. **validates:** 1–5 photos up to 8 MB each, recognised as JPEG/PNG/WebP **by their first bytes**; the signature must be a PNG up to 1 MB; notes up to 4000 characters
   2. if this `clientSubmissionId` was already stored, it's an offline retry: returns that report (and completes the job if needed)
   3. the job must be assigned to this worker (403), Started (409), and have no report yet (409 `report_exists`)
   4. **writes the files** under random names (`jobs/7/3f2a….jpg`)
   5. **one transaction:** locks the job row, re-checks the rules, inserts the report and photo rows, commits
   6. if anything failed after the files were written, **deletes those files** (no orphans)
   7. with `complete=true`, calls `JobService.CompleteAsync`, which sees that the report exists → Completed, and writes the history row
5. Angular shows a success snackbar and returns to the job page, which shows "Completed 03:01".
6. **Planner:** `GET /api/jobs/7/report` returns the URLs. `<img [appAuthSrc]>` fetches each with the token. `FilesController` checks that the user is office staff, or the worker assigned to that job (otherwise 404).

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| Report + complete in **one** request (`complete=true`) | One tap for the worker; one item to retry when offline (M11) | Two separate calls that can half-succeed |
| Files on disk / a volume, **paths** in MySQL | Databases are poor at large blobs (backups, memory); disk is cheap; `IFileStorage` can later point at cloud storage | `BLOB` columns |
| Magic-byte check, not file extension / Content-Type | The client controls the name and type; an `.exe` renamed to `.jpg` is refused | Trusting what the client says |
| Random server-side names | Prevents overwriting files and path tricks (`../../web.config`); hides customer names in file names | The uploaded file's name |
| Path-traversal guard in `LocalFileStorage.Resolve` | Even if a bad path reached the DB, it can't read outside the uploads folder | Plain `Path.Combine` |
| Files first, then DB, with cleanup | A disk can't join a DB transaction; this order never leaves rows pointing to missing files, and the cleanup removes orphans | DB first (rows pointing to files that failed to write) |
| Authorised file endpoint, not static files | Photos show customers' premises and signatures (personal data) | `wwwroot/uploads` publicly readable |
| `<img [appAuthSrc]>` with blob URLs | `<img src>` can't send a bearer token | Putting the token in the URL (it would leak into logs and history) |
| Shrink photos on the phone (1600px, JPEG 80%) | A 12 MP photo of 5 MB becomes about 300 KB: far faster on mobile data. It also **drops EXIF metadata** (which can contain GPS) | Uploading the originals |
| Our own signature pad (~120 lines) | No extra dependency; easy to explain in the viva; pointer events cover finger, pen and mouse | A library |
| One `clientSubmissionId` per page visit | Pressing Send again after a timeout is the same report, so no duplicates | A new id per tap |

## What breaks if…
- **`DetectImage` is removed:** any file (HTML, scripts, executables) can be uploaded and later served back to planners.
- **The `finally` cleanup is removed:** every failed submission leaves files on disk that nothing references.
- **`AuthorizeFileAsync` is removed:** any logged-in worker can download every customer's photos and signatures by counting ids.
- **`[RequestSizeLimit]` / `RequestFormLimits` are removed:** Kestrel's 30 MB default rejects large but valid reports (5 photos taken without shrinking).
- **`downscaleImage` is removed:** uploads are 10–20× bigger, slow on 3G, and photos carry the phone's GPS metadata.
- **`setPointerCapture` is removed from the pad:** a finger sliding off the edge stops the line, and the stroke breaks.

## Verified
- **Unit tests:** 97 pass (11 new). They cover valid upload; complete; duplicate submission → one report; no photos; 6 photos; a fake `.jpg` (`MZ…`) refused; a JPEG signature refused; another worker's job → 403; a job not started → 409; a second report → 409; DB failure → files cleaned up.
- **curl against MySQL:**
  - a fake JPEG → 400 "Photos must be JPEG, PNG or WebP images"; no signature → 400; another worker → 403
  - a valid report sent **twice** with the same id → one report, job Completed
  - the planner downloads the photo (200 image/png); another worker → 404; no token → 401
- **Browser (375px, staff1):**
  - pressing Send with nothing filled in → messages under both steps and a snackbar
  - added a 3000×2000 photo → thumbnail, 1/5. **The stored file is 1600×1067 (217 KB → 30 KB)**
  - drew a signature → "Signed." → Send → the job page shows "Completed 03:01"
- **Office panel:** "Submitted by Usman Tariq · 6 Dec, 03:01", the notes, the photo (1600×1067 via blob URL), and the signature "Signed by Mehwish Khan".

## How to demo
1. Phone: staff1 → start a job → **Record report** → **Take photo** (the camera opens) → hand the phone to the "customer" to sign → **Send report & complete job** → watch the progress bar → "Completed".
2. Laptop: Jobs → filter *Completed* → open the job → the report shows the photo (tap to enlarge) and the signature.
3. Swagger: open a photo URL without authorising → 401. Explain why files aren't public.
