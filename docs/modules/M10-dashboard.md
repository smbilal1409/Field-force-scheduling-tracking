# M10 – Dashboard

**Owner:** Member E · **Covers brief items:** "A dashboard: jobs completed today, jobs in progress, jobs overdue, and jobs not yet assigned"; "Dashboard figures, computed on the server rather than by downloading everything and counting it in Angular".

## What it does
The office home page answers "is the day going to plan?":
- **4 KPI cards:**
  - Completed today (x / total, with a progress bar)
  - In progress
  - **Overdue** (turns red when above 0)
  - **Not assigned yet** (turns orange when above 0)
- **Every card is a link** to the jobs list with the matching filter (e.g. `/office/jobs?overdue=true`).
- **Field staff today:** each person's done/total, with a stacked bar (completed, failed, in progress, to do) and an on-duty dot.
- **Overdue jobs:** the 10 oldest, with site, assignee and due time. "Nothing is overdue. The day is on track." when there are none.
- **Refreshes every 30 s**; a failed background refresh keeps the last figures instead of blanking the page.

## Files
| File | Purpose |
|---|---|
| `Core/Dtos/DashboardDtos.cs` | Summary DTO, per-staff and overdue rows (classes, see decisions) |
| `Core/Interfaces/IDashboardRepository.cs`, `Core/Services/DashboardService.cs` | Contract; the service adds company "today" and "now" |
| `Infrastructure/Repositories/DashboardRepository.cs` | **One round trip, three SQL statements:** headline counts, per-staff progress, overdue list |
| `Api/Controllers/DashboardController.cs` | `GET /api/dashboard/summary?date=` (office only) |
| `frontend/.../dashboard/dashboard.page.ts` | The page (replaces the M02 placeholder) |

## How the numbers are computed (SQL)
```sql
SELECT SUM(CASE WHEN j.scheduled_date = @date THEN 1 ELSE 0 END)                        AS total_today,
       SUM(CASE WHEN j.scheduled_date = @date AND j.status = 'Completed' THEN 1 ELSE 0 END) AS completed_today,
       SUM(CASE WHEN j.status = 'Started' THEN 1 ELSE 0 END)                             AS in_progress,
       SUM(CASE WHEN <overdue> THEN 1 ELSE 0 END)                                         AS overdue,
       SUM(CASE WHEN j.status = 'Created' AND j.scheduled_date >= @today THEN 1 ELSE 0 END) AS unassigned
  FROM jobs j;
```
`SUM(CASE WHEN …)` is **conditional counting**: MySQL reads the rows once and keeps several counters at the same time, instead of running five `COUNT(*)` queries. The per-staff part uses `LEFT JOIN … GROUP BY`, so people with no jobs still appear (with 0). **Overdue** has the same definition everywhere (job list, job DTO, dashboard): *not finished and the time window has ended*, in company time.

Definitions:
- **Completed today:** scheduled today and completed.
- **In progress:** started and not finished (any date).
- **Overdue:** window has passed, not finished.
- **Not assigned:** unassigned, dated today or later (overdue unassigned jobs are counted under Overdue).

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| Counted in SQL on the server | Required by the brief, and it scales: the browser receives about 1 KB of numbers, not thousands of jobs | Download all jobs and count in Angular |
| One round trip (`QueryMultiple`) | Three result sets, one network call, a consistent moment | Three API calls |
| Cards link to filtered lists | From "3 overdue" to the three jobs in one click; reuses the M06 list | Static numbers |
| 30 s polling; keep the old data on a failed refresh | Live enough for an office screen; a network blip doesn't blank the page | Manual refresh only; an error screen on every hiccup |
| Classes (not positional records) for the per-staff/overdue rows | MySQL returns `COUNT`/`SUM` as BIGINT/DECIMAL; Dapper converts these for **properties** but requires exact types for **constructor** parameters | Casting in SQL (MySQL can't cast to a 32-bit INT) |

## What breaks if…
- **The overdue condition differs from the job list's:** the card says 3 but the linked list shows 2. One definition, copied in one place per layer, is what keeps them equal.
- **`LEFT JOIN` becomes `JOIN` in the per-staff query:** workers with no jobs today vanish from the list, which hides spare capacity.
- **The "quiet" refresh error handling is removed:** a single failed refresh replaces the whole dashboard with an error screen.
- **`DashboardService` uses `DateTime.Today` (server time):** after midnight UTC but before midnight in Pakistan (or the other way round), "today" is the wrong day.

## Verified
- **API vs independent SQL on the same data (14:34 PKT):** total 16, completed 4, failed 2, in progress 3, overdue 3, unassigned 5. **Identical.**
- Per-staff rows (e.g. Usman 6 jobs: 2 completed, 1 failed, 2 in progress); overdue list oldest first; `?date=yesterday` → 4 total, 2 completed, 1 failed.
- Field staff calling the endpoint → 403.
- **Browser:** the KPI cards show the same numbers; the Overdue card is red and the Unassigned card is orange; clicking **Overdue** opens `/office/jobs?overdue=true` with the "Overdue only" chip selected and the same 3 jobs.

## How to demo
1. Log in as **Planner** → the dashboard. Read the four numbers aloud.
2. Click **Overdue** → the filtered list → open a job → **Reassign** (M06).
3. On a phone, complete a job (M08). Within 30 s, "Completed today" goes up on the laptop without a refresh.
4. Swagger: `GET /api/dashboard/summary` → show that the response is just numbers (the counting happened in MySQL).
