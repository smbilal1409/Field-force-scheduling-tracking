# M11 – Offline support (PWA + outbox)

**Owner:** Member D · **Covers brief items:** the problem "**Offline.** Field staff lose signal; that is normal, not an edge case. At minimum, say what your app does when a submission fails. Storing the work and sending it later is worth real credit."

## What the app does when a submission fails
| Situation | What happens |
|---|---|
| **No signal when tapping Start / Can't do it / Complete** | The action is **saved on the phone** (IndexedDB) and shown at once: the job turns "In progress" / "Failed", a blue banner says "Saved on this phone – will be sent automatically", and a cloud badge with a counter appears in the top bar. |
| **No signal when sending a report** | The **whole report, photos and signature included (as Blobs)**, is saved on the phone. The worker goes back to the job, which shows as completed and waiting to sync. |
| **No signal while on duty** | Location points move from memory into the saved outbox and are sent later with their original times. |
| **Signal comes back** | The outbox replays everything **in the original order** when the browser fires `online`, every 30 s, and whenever the app opens (even after the phone was switched off). |
| **The first attempt actually reached the server and only the reply was lost** | No problem: every request carries an id (`clientRequestId`, `clientSubmissionId`, or the point's `recordedAt`) and the server ignores duplicates (M05, M08, M09). **Each action is applied exactly once.** |
| **The server refuses a queued item** (e.g. the planner reassigned or completed the job meanwhile) | It's marked **refused**, with the server's own reason, and the badge turns red. It doesn't block the rest of the queue. The worker can review it in the sync sheet and discard it (with confirmation). |
| **The app is opened without signal** | In production the **service worker** serves the app itself (HTML, JS, CSS, icons, fonts) and the last-read job data (`/api/me/jobs`, `/api/jobs/{id}`, …) from its cache. Within a visit, jobs already opened are also kept in memory. |
| **Logging out on a shared phone** | Cached API responses are deleted, so the next person can't read the previous user's jobs offline. Outbox items belong to the user who created them; only that user's session sends them. |

## Files
| File | Purpose |
|---|---|
| `ngsw-config.json`, `angular.json` (`serviceWorker`), `app.config.ts` (`provideServiceWorker`) | Angular service worker: app-shell prefetch, lazy assets and fonts, "freshness" cache for field reads (network first, cache after 6 s or offline) |
| `public/manifest.webmanifest`, `public/icons/*` | Installable PWA ("Add to home screen"), standalone, portrait |
| `core/offline/idb.ts` | 40-line IndexedDB wrapper (put / delete / all-by-age) |
| `core/offline/outbox.service.ts` | **The outbox:** `send()` (try now, store if offline), `enqueue()`, FIFO `flush()`, retry rules, `retry` / `discard`, signals for the UI |
| `core/offline/pending-overlay.ts` | Applies queued actions on top of server or cached job data, so the screen shows what the worker did |
| `features/field/field-jobs.api.ts` | Start / complete / fail now go through the outbox; in-memory cache of opened jobs |
| `features/field/report/report.page.ts` | Builds the report as storable parts; queues it on network failure, or behind an earlier queued action |
| `core/tracking/location-tracker.service.ts` | Moves unsent points into the outbox when offline |
| `layout/field-shell/field-shell.ts`, `sync-sheet.ts` | Cloud badge (offline / waiting / refused), sheet listing items with "Send now" and "Discard" |
| `core/auth/auth.service.ts` | Clears the service worker's data caches on logout |

## Outbox rules
- **Queue only when the API is unreachable:** status 0 (no answer), or 502/503/504 (nginx up but API down). Validation errors (400) are shown at once, as before.
- **Order matters:** "start" must reach the server before "report", and the report before "complete". So if anything is already waiting for this user, a new action goes **behind** it instead of overtaking it. Replay stops at the first item that can't be sent yet.
- **Retry later:** network errors, 5xx, 408, 429. **Give up and show the user:** other 4xx (409 invalid transition, 403 not assigned, 404). **Pause:** 401 (logged out); everything is kept until they log in again.
- **Storage:** IndexedDB, not localStorage. It survives restarts, holds megabytes, and can store Blobs (photos).

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| Our own outbox on top of HttpClient | We control order, ids, retries and the UI; easy to explain; works the same with or without a service worker | Background Sync API (not supported in Safari/iOS); having the service worker replay POSTs (harder to show to the user) |
| Server-side idempotency (built in M05/M08/M09) | Retrying is only safe if duplicates are harmless; without it an offline queue creates double "Started" rows and double reports | A client-only "did it work?" guess |
| Optimistic display (`applyPending`) | The worker continues the job flow offline: start → report → complete | Blocking the screen with "no connection" |
| Refused items are kept and shown, not retried forever | A 409 never turns into 200 by waiting; the worker must know their action didn't happen | Silently dropping (dishonest) or endlessly retrying (blocks the queue) |
| Service worker "freshness" for reads, 6 s timeout | Always fresh data when online; still opens in a dead zone | "performance" (cache first, which can show stale assignments) |
| Clear data caches on logout | Shared phones: privacy of the previous user's jobs | Leaving cached responses |

## Limitations (honest) and next steps
- **Times recorded while offline:** the server stamps `started_at` / `completed_at` when the request *arrives*. The phone's own action time is kept for location points but not yet for job status. Next step: send `occurredAt` with each action and let the server accept it within limits.
- The service worker runs only in production builds served over **HTTPS or localhost** (see the README's phone-demo tunnel). The Claude Code browser pane used during development doesn't allow service workers, so the app-shell cache was checked by build output (`ngsw.json` with 63 app-shell files) rather than by a live offline reload. To try it: Chrome DevTools → Application → Service Workers, then tick "Offline".
- If the server refuses a queued report (rare: the job was reassigned), its photos are discarded together with it once the worker confirms.

## What breaks if…
- **The `pending().some(...)` "queue behind" check is removed:** with signal back, a report could reach the server before the queued "start", get 409, and be refused.
- **The server's duplicate checks are removed:** a reply lost on a bad connection makes the outbox resend, so two history rows or two reports.
- **The outbox uses localStorage:** photos can't be stored (strings only, about 5 MB), so offline reports lose their pictures.
- **The 4xx → "rejected" rule is removed:** one refused item blocks everything behind it forever.
- **The `caches.delete` on logout is removed:** the next person on a shared phone can read the previous user's cached jobs while offline.

## Verified (production build, 375px, staff5)
1. **API stopped** (the proxy drops the connection, which looks like no signal to the browser) → tap **Start** → "No connection – saved on this phone", status **In progress**, blue "Saved on this phone" banner, badge "1 change(s) waiting to be sent".
2. **API started** → after about 12 s the outbox sent it automatically. The database has exactly **one** "Assigned → Started" row, with the client request id. The banner and badge disappeared.
3. Filled the report (photo + signature) → **API stopped** → Send → IndexedDB holds the report with `photos: image/jpeg 27 KB` and `signature: image/png 18 KB` → **page reloaded** with the API back → outbox emptied; the database has job **Completed**, **one** report with 1 photo, and one "Started → Completed" row.
4. Put a "fail" for the already-completed job into the outbox → reopened → marked **refused** with "This job is already completed, so it cannot be marked as failed.", red badge → sheet → **Discard** → confirmation → "Everything has been sent."
5. `ng build` (production): the service worker is generated (`ngsw.json`: app-shell 63 files, assets/fonts, `field-reads` data group); the manifest and icons are served.

## How to demo
1. On the phone, open a job. Switch on **flight mode**.
2. **Start job** → it works offline; show the banner and the cloud badge with "1".
3. **Record report** → take a photo, get a signature → Send → "saved on this phone".
4. Tap the cloud badge → the sheet lists the 2 waiting changes.
5. Switch flight mode **off** → within seconds the badge disappears. On the laptop the job is Completed with the photo and signature, and the history shows each step **once**.
