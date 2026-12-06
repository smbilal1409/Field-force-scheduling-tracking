# Viva guide – Member D: Field app, Reports & Offline (M07, M08, M11)

## 1. The 60-second pitch
"I built everything the field worker uses on the phone.
- **The phone app:** today's jobs in order, and a job page with directions, a tap-to-call contact and **one big action button in thumb reach**.
- **The report:** notes, photos and a signature drawn with a finger, sent and completed in one tap. Photos are shrunk on the phone first. The server checks the real file type and stores files under random names. Only authorised users can download them.
- **Offline mode:** if there's no signal, actions and whole reports, photos included, are saved on the phone and sent automatically later, in order, exactly once."

## 2. Concepts to know first
- **Responsive / mobile-first:** design for 375px first; the important action sits at the bottom (thumb reach) in a fixed bar.
- **`multipart/form-data`:** how a browser uploads files plus text fields in one request (`FormData`).
- **Magic numbers:** the first bytes of a file identify its real type (JPEG `FF D8 FF`, PNG `89 50 4E 47…`). The file name and the `Content-Type` header can lie.
- **Canvas:** a pixel surface you draw on in JavaScript; `toBlob()` turns it into an image file.
- **Pointer Events:** one API for mouse, touch and pen (`pointerdown/move/up`). `setPointerCapture` keeps the stroke when the finger leaves the box.
- **Blob / object URL:** binary data in the browser; `URL.createObjectURL(blob)` makes a temporary `blob:` URL for `<img src>`.
- **IndexedDB:** the browser's built-in database. It survives restarts, holds megabytes and can store Blobs (localStorage only holds small strings).
- **Service worker:** a script between the page and the network that can serve cached files and responses, so the app opens offline. HTTPS or localhost only.
- **Idempotency:** a request can be repeated safely; the server recognises it by a client-generated id.
- **PWA:** a web app with a manifest and a service worker, installable to the home screen.

## 3. Code walkthrough
**Field app (M07)**
1. `features/field/today/today.page.ts`: `api.myJobs()` (server-ordered by window and priority); `nextId` (the started job, or the first unfinished one); progress; `applyPending` overlays offline actions.
2. `features/field/job/job.page.ts`:
   - the sticky `.actionbar`; buttons come from `allowedActions`
   - `start()` → confirm → `api.start(job)`
   - `finish()` goes to the report page when there's no report yet
   - `markFailed()` → `FailSheet` (bottom sheet with quick reasons)
   - `applied()` handles `queued: true` (offline)
   - the Directions URL and the `tel:` link
3. `core/util/uuid.ts`: `crypto.randomUUID()`, with a fallback for non-HTTPS phones.

**Reports (M08)**
4. `features/field/report/report.page.ts`:
   - `addPhotos()` → `downscaleImage` (1600px JPEG, EXIF removed)
   - `submit()` builds `parts` (fields + Blobs) and POSTs with upload progress
   - on a network error → `queueOffline()`
   - one `submissionId` per page visit
5. `shared/ui/signature-pad/signature-pad.ts`: devicePixelRatio scaling; quadratic curves through midpoints (smooth lines); `toBlob('image/png')`.
6. `Core/Services/ReportService.cs`:
   - `Validate` (1–5 photos up to 8 MB, `DetectImage` by magic bytes, signature must be a PNG)
   - idempotency on `ClientSubmissionId`
   - ownership and status checks
   - **files first, then rows in a locked transaction**; the `finally` deletes the files if the rows weren't committed
   - `complete=true` → `JobService.CompleteAsync`
   - `AuthorizeFileAsync` for downloads
7. `Infrastructure/Storage/LocalFileStorage.cs`: random GUID names; `Resolve()` refuses paths that escape the uploads folder (`../`).
8. `Api/Controllers/ReportsController.cs`: `[RequestSizeLimit]` of 45 MB; `IFormFile` is converted to `UploadedFile` (Core doesn't know ASP.NET). `FilesController` serves photos and signatures after the authorisation check.
9. `shared/ui/auth-image/auth-image.ts`: `<img [appAuthSrc]>` downloads the image with the token (an `<img>` can't send headers) and shows a `blob:` URL.

**Offline (M11)**
10. `core/offline/idb.ts`: the IndexedDB wrapper (put / delete / all ordered by `createdAt`).
11. `core/offline/outbox.service.ts`:
    - `send()`: try now; on `isNetworkError` (status 0 or 502/503/504) → store it and return `queued: true`
    - if something older is waiting, queue behind it (keeps the order)
    - `flush()`: FIFO; on success → delete; network or 5xx → stop and keep; 401 → pause; other 4xx → mark "rejected" with the server's reason
    - triggers: the `online` event, every 30 s, and app start
12. `core/offline/pending-overlay.ts`: `applyPending` shows the effect of queued actions (start → In progress, report → Completed).
13. `layout/field-shell/field-shell.ts` + `sync-sheet.ts`: the cloud badge with a counter; the sheet lists waiting and refused items (Send now, Discard with confirmation).
14. `ngsw-config.json` + `provideServiceWorker`: prefetch the app shell; a "freshness" cache for job reads (network first, cache after 6 s).
15. `core/auth/auth.service.ts` → `logout()` deletes the service worker's data caches (shared phones).

## 4. Why it is built this way
| Decision | Why / alternative |
|---|---|
| One sticky primary action | One-handed phone use; no hunting for buttons |
| Report + complete in one request | One tap; one offline item; no half-done state |
| Magic-byte check | Extension/Content-Type are chosen by the client and can lie |
| Files on disk, paths in MySQL | DB blobs bloat backups; `IFileStorage` could become cloud storage |
| Files first, then DB, with cleanup | A disk can't join a DB transaction; this order never leaves rows pointing to missing files |
| Authorised file endpoint | Photos and signatures are personal data; no public folder |
| Shrink photos on the phone | 5 MB → about 300 KB on mobile data; also strips GPS metadata |
| Our own outbox | Controls order, ids and the UI; Background Sync isn't supported on iOS |
| Server-side idempotency | Retries after lost replies must never duplicate |
| IndexedDB, not localStorage | Blobs and large data; survives restarts |

## 5. What breaks if…
1. **`DetectImage` is removed:** any file (an HTML page with script) can be uploaded and later opened by planners.
2. **The `finally` cleanup in `SubmitAsync` is removed:** failed submissions leave orphan files on disk.
3. **`AuthorizeFileAsync` is removed:** any worker can download any customer's photos by guessing ids.
4. **`setPointerCapture` is removed:** strokes break when the finger slides off the pad.
5. **The "queue behind older items" rule is removed:** the report reaches the server before the queued "start" → 409 → refused.
6. **4xx → "rejected" is removed:** one refused item blocks the whole queue forever.
7. **IndexedDB is replaced by localStorage:** queued reports lose their photos (strings only, about 5 MB).
8. **`caches.delete` on logout is removed:** the next user of a shared phone can read cached jobs offline.

## 6. Likely viva questions
1. **What does the app do when a submission fails?** Network failure → saved on the phone and shown as done, with a "will be sent automatically" banner; replayed later in order. Server refusal → shown with the reason, and the worker can discard it.
2. **How do you make sure a retried action isn't applied twice?** Each action has a `clientRequestId` (reports a `clientSubmissionId`); the server checks it and the column is UNIQUE.
3. **Why does order matter in the outbox?** start → report → complete: the server refuses a report for a job that isn't started.
4. **Where are queued photos kept?** In IndexedDB, as Blobs inside the outbox item.
5. **What does the service worker cache?** The app shell (HTML/JS/CSS/icons) and recent job reads. It doesn't cache POSTs; the outbox handles those.
6. **How do you check uploads are images?** By the first bytes (JPEG/PNG/WebP magic numbers), plus size and count limits, and the signature must be a PNG.
7. **Why random file names?** No overwriting or path tricks, and customer names don't leak in URLs.
8. **How does the office see a protected photo in an `<img>`?** The `AuthImage` directive downloads it with the token and sets a `blob:` URL.
9. **Why shrink photos on the phone?** Faster upload on mobile data, less storage, and the EXIF data (GPS location) is removed.
10. **How is the signature drawn smoothly?** Pointer events collect points; each segment is a quadratic curve through the midpoints; the canvas is scaled by devicePixelRatio so it's sharp on phones.
11. **What happens if the planner reassigns a job while the worker is offline and has started it?** The worker's queued start is refused (403 "not assigned to you"); the sync badge turns red with that reason.
12. **Why can't you test the service worker in `ng serve`?** It's enabled only in production builds (`!isDevMode()`) and needs HTTPS or localhost.
13. **What's left to improve offline?** The server stamps action times on arrival; next we'd send `occurredAt` from the phone.

## 7. Hands-on exercises
1. Change the maximum number of photos to 6 on both server (`MaxPhotos`) and client (`MAX_PHOTOS`), and test 7 → error.
2. Show the queued-item count on the Today page header too.
3. Add a "Retry" button for refused items in the sync sheet (the method `outbox.retry` already exists).
4. Write a unit test for `ReportService`: a photo of exactly 8 MB is accepted, 8 MB + 1 byte is refused.
5. Show the photo upload size saving to the user ("4.1 MB → 310 KB").

## 8. Demo script (use a real phone over the HTTPS tunnel)
1. Field login → Today: "Up next" → open the job → Directions / Call.
2. Start → confirmation → banner. Record report → camera photo → the "customer" signs → Send → Completed.
3. Laptop: Jobs → the job → the photo and signature in the panel.
4. **Flight mode on** → start the next job → "Saved on this phone" with the badge showing 1 → **flight mode off** → the badge disappears; on the laptop the job is Started, with the history shown once.
