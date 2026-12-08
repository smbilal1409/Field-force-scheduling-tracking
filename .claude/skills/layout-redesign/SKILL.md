---
name: layout-redesign
description: FieldForce layout & UX redesign proposals (structure, placement of bars, buttons and panels) on top of the approved Plum colour theme – office shell, login, planner dashboard, administrator dashboard, field worker "Today" screen. Each idea has an ID (S1, L1, P1, A1, F1…) the user can approve or reject. Use whenever changing page structure, moving navigation/actions, or implementing an approved layout idea. STATUS: IMPLEMENTED on dev_irha (8 Dec 2026) – S1–S4, P1–P5, A1–A3, F1–F5; preview kept in docs/design/layout-redesign-preview.html.
---

# FieldForce – layout redesign (proposal)

Colours, type, radius and shadows come **only** from the `plum-theme` skill – this skill never changes them.
This skill is about **where things are** and **how a screen is structured**: navigation, headers, primary actions,
grouping of information, and the one-handed field layout.

Preview of every idea (current vs proposed, side by side): `docs/design/layout-redesign-preview.html`
(open the file in a browser; no build needed). Implement an idea only after the user has approved its ID.

## Principles

1. **One place for the main action.** Every office page has a page header row: title + short context on the left,
   secondary actions then **one** primary button on the right. Nothing important lives only in a menu.
2. **Attention first, statistics second.** Dashboards lead with what needs a decision (overdue, unassigned),
   then the numbers.
3. **Fewer boxes.** Related figures sit in one card with dividers instead of many floating cards.
4. **Thumb zone on phones.** Field actions live in the bottom 40% of a 375px screen; the top bar only shows status.
5. **Same data, new arrangement.** An idea that needs data the API does not return yet is marked **[needs API]**
   and is built only with a backend change (Dapper query + SQL, never counting in Angular).

## S – Office shell (`layout/office-shell/*`)

| ID | Idea | Notes |
|---|---|---|
| S1 | Collapsible sidebar: 248px ↔ 72px icon rail, toggle button at the bottom of the sidebar, state kept in `localStorage` (try/catch). Tooltips on rail icons. | Below 1024px keep the overlay drawer. |
| S2 | User chip (avatar, name, role, sign-out menu) moves from the top bar to the **bottom of the sidebar**. | Frees the top bar. In rail mode only the avatar shows. |
| S3 | Top bar becomes a slim page header: breadcrumb (`Office / Jobs`) + page title, and the page's primary action on the right (e.g. **New job** on Jobs, **Add customer** on Customers). | Each page passes its actions into the header via content projection or a small `PageActions` service – no logic moves. |
| S4 | Optional "today" chip in the top bar (`Tue 8 Dec · 12 jobs`) linking to the schedule. | Uses the dashboard summary already loaded. |

## L – Login (`features/auth/login/*`)

| ID | Idea | Notes |
|---|---|---|
| L1 | Brand panel keeps the left side but shows a small **product preview** (a static mini dashboard drawn in HTML/CSS) instead of only a bullet list. | Pure markup + SCSS. |
| L2 | Demo accounts become three **role cards** (Planner / Administrator / Field staff) with icon + one-line description; tapping one fills the form. Placed **above** the form under a "Try a demo account" caption, collapsible. | Same `useDemo()` handler. |
| L3 | "System status" moves to a footer line with a small status dot; "Forgot password?" is **not** added (no feature behind it). | |

## P – Planner dashboard (`features/office/dashboard/*`, role Planner)

| ID | Idea | Notes |
|---|---|---|
| P1 | Header row: greeting + date on the left; **Schedule** (secondary), **Live map** (secondary), **New job** (primary) on the right. | New job opens the existing job form dialog. |
| P2 | KPI strip: one card, five figures separated by dividers (Completed x/y with progress, In progress, Overdue, Unassigned, On duty). Each figure still links to the filtered jobs list. | Replaces four separate cards; dark hero card stays for "Completed". |
| P3 | **"Needs attention"** panel on the left (2/3 width): overdue + unassigned jobs in one list, each row with an inline action (**Assign** / **Open**). | Unassigned rows **[needs API]**: summary returns only overdue jobs today. |
| P4 | Field staff panel moves to the right (1/3 width) as a compact list: avatar with duty dot, name, "3 of 5 done", thin stacked bar. | Same data as today. |
| P5 | Footer line "refreshed every 30 s" becomes a small "Updated 10:42 · refresh" control in the header. | Calls existing `load()`. |

## A – Administrator dashboard (same page, role Administrator)

Admin sees everything the planner sees (P1–P5) plus:

| ID | Idea | Notes |
|---|---|---|
| A1 | **Quick actions** row under the header: Add staff member, Add customer, Add site, System status – four small tiles. | Links/dialogs that already exist. |
| A2 | **Records** card in the right column: counts of active staff, customers, sites. | **[needs API]** – add counts to the summary SQL. |
| A3 | Role badge "Administrator" next to the greeting so the user knows why they see more. | |

Implementation: one `DashboardPage`, extra blocks behind `auth.hasRole(['Administrator'])`. The server still enforces roles.

## F – Field worker (`layout/field-shell/*`, `features/field/today/*`)

| ID | Idea | Notes |
|---|---|---|
| F1 | **Up next hero card** at the top of Today: time window, title, customer/site, address, and two big buttons **Navigate** (opens maps URL) and **Open job**. | Navigate uses the site address/coordinates already in the job. |
| F2 | Remaining jobs as a **timeline list**: time on a left rail, compact card on the right, done jobs collapsed under "Finished (n)". | |
| F3 | **Bottom navigation bar** (thumb zone): Today · Sync (with outbox count badge) · Account. The duty switch stays in the top bar but grows to full text pill; the sync icon leaves the top bar. | Sync opens the existing sync sheet; Account opens the existing menu as a bottom sheet. |
| F4 | **Off-duty banner card**: when off duty, Today starts with a card "You're off duty – Go on duty to share your location" with a full-width button. | Same `tracker.setOnDuty(true)`. |
| F5 | Progress ring (done / total) next to the greeting instead of the thin progress bar. | Pure SVG. |

## Rules when implementing an approved idea

- Work on branch `dev_irha`. One commit per idea group, e.g. `feat(ui): collapsible office sidebar (S1, S2)`.
- Markup/SCSS and layout-only TypeScript (a `collapsed` signal, a `PageActions` holder) are fine; do not change API calls,
  form controls, validators, guards or routes. **[needs API]** ideas follow the `backend-feature` skill.
- Keep loading / empty / error (`<app-state-view>`), confirm dialogs, snackbars and server-error mapping intact.
- Check 375px, 768px and 1280px; field screens one-handed at 375px; `npx ng build` passes; then `/verify`.
- Update this file: move implemented IDs to an "Implemented" list and set STATUS accordingly.
