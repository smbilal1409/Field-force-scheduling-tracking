# M07 – Field app: today's jobs and job actions

**Owner:** Member D · **Covers brief items:**
- "Login and see today's jobs in the order they should be done"
- "Open a job and see the site, the contact, and what has to be done"
- "Start a job, complete it, or mark it failed with a reason"
- "usable one-handed on a phone"; "tap targets big enough for a thumb"

## What it does
- **Today:**
  - a greeting, progress ("0 of 2 done · 2 to go" plus a progress bar)
  - job cards in the server's order (time window, then priority); the whole card is the tap target
  - the job in progress, or the next one, is highlighted **"Up next"**
  - finished jobs fade out
- **Job page:**
  - status, priority and time window
  - the site card: customer, address, **access notes**, a small map, and a **Directions** button (opens Google Maps)
  - **Call** the site contact, and the instructions
- **Sticky action bar** at the bottom (54px buttons, in thumb reach): **Start job** → **Record report** (M08) → **Complete job**, plus **"Can't do it"**, which opens a **bottom sheet** with one-tap common reasons.
- Start and complete ask for confirmation. Every action shows a success snackbar. Finished jobs show a banner instead of buttons.

## Files
| File | Purpose |
|---|---|
| `features/field/field-jobs.api.ts` | `/api/me/jobs`, get, start, complete, fail – each with a fresh `clientRequestId` |
| `core/util/uuid.ts` | UUID v4 with a fallback when `crypto.randomUUID` is missing (plain-http phones) |
| `features/field/today/today.page.ts` | Today list (replaces the M02 placeholder) |
| `features/field/job/job.page.ts` | Job page and sticky action bar |
| `features/field/job/fail-sheet.ts` | Failure-reason bottom sheet |
| `app.routes.ts` | `/field/jobs/:id`, plus a placeholder for `/field/jobs/:id/report` (M08) |

## Request flow: "Can't do it"
1. Tap **Can't do it** → `MatBottomSheet` opens `FailSheet` → tap "No access to the site" (or type a reason) → **Mark as failed**. The button stays disabled while the reason is empty.
2. `FieldJobsApi.fail(id, reason)` → `POST /api/jobs/9/fail { clientRequestId, reason }`.
3. Server (M05): the worker must be the assignee (403 otherwise); the state machine allows Started → Failed; the reason is stored on the job and in the history.
4. The page swaps in the updated job: a red "Marked as failed – No access to the site" banner, and the action bar disappears (`allowedActions` is empty). A snackbar says "Job marked as failed. The office has been told."
5. If the planner had reassigned the job a moment earlier, the server answers 403/404/409; the page shows the server's message and reloads.

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| **One** primary action in a fixed bottom bar | Phones are used one-handed; the bottom of the screen is thumb reach. One obvious next step means no hunting | Buttons at the top of the page |
| Buttons come from the server's `allowedActions` | The phone can never offer an impossible move | Client-side status logic |
| "Record report" instead of "Complete" until a report exists | The server requires a report before completing (M05); the button leads there instead of failing with 409 | Showing Complete and failing |
| Bottom sheet with quick reasons | Faster than typing on a phone, and gives the office consistent wording | A dialog with an empty text box |
| Directions via a Google Maps URL | Opens the phone's maps app with turn-by-turn navigation; no API key | Building routing ourselves (out of scope) |
| `tel:` link for the contact | One tap to call | Showing the number to copy |
| A fresh `clientRequestId` per action | Retries (bad signal) are applied once by the server; ready for the M11 offline queue | Plain POSTs |
| UUID fallback | `crypto.randomUUID()` only exists on HTTPS/localhost; a phone on plain http over the LAN would crash | Assuming a secure context |
| 404 shown as "not assigned to you (any more)" | Explains the common case: the planner reassigned it | A generic error |

## What breaks if…
- **`position: fixed` on `.actionbar` is removed:** the buttons end up at the very bottom of a long page, and the worker has to scroll after every action.
- **The field shell's bottom padding (96px) is removed:** the last card is hidden behind the action bar.
- **The `newUuid()` fallback is removed:** on a phone using plain http, every action throws "randomUUID is not a function".
- **The reason check in `FailSheet` is removed:** an empty reason reaches the server and comes back as 400; the sheet has closed, so the user is confused.
- **`hasReport` handling in `finish()` is removed:** "Complete" always fails with 409 `report_required`.

## Verified (browser at 375×812, as Hira – staff4)
- Today: "Good morning, Hira · 0 of 2 done · 2 to go", "Up next" on the 09:00 job, cards in time order, Urgent badge on the second.
- The job page shows the site, access note "School hours only.", the map, Directions, "Call +92 42 3570 1006", the instructions, and the bar "Can't do it | Start job".
- **Start** → confirmation → snackbar "Job started. Good luck!" → banner "Started at 02:51" (correct local time) → the button becomes **Record report**.
- **Can't do it** → bottom sheet with 5 quick reasons → "No access to the site" → banner "Marked as failed", the action bar is gone, and a snackbar appears.
- Layout: page width = 375 (no sideways scroll); action buttons are 54px tall; the only targets under 44px are Leaflet's own map zoom buttons and credits.

## How to demo (on a real phone, see README: HTTPS tunnel)
1. Log in as **Field staff** (staff1–5) → today's list with "Up next".
2. Open the job → **Directions** opens Maps, **Call** dials the contact.
3. **Start job** → confirm → the banner and the new button appear.
4. On another job → **Can't do it** → tap a reason → it's marked as failed. On the office laptop, the job detail panel shows the reason in its history.
