---
name: plum-theme
description: FieldForce "Plum" visual language (Muted Plum + Soft Mauve + Cream) – exact colour tokens, muted status colours, typography, radius, shadows, sidebar/top bar, KPI cards, tables, forms, buttons, field phone layout, and where each rule lives in the Angular code. Use whenever restyling or creating any FieldForce screen (the approved theme). STATUS: approved and applied (Dec 2026).
---

# FieldForce – Plum theme

Soft, calm, professional. Cream page, white cards, dark charcoal text, **one** brand colour (muted plum) used for the
things that matter: the primary action, the active nav item, focus, key figures and chart highlights. Soft mauve is a quiet
supporting tone only (never text, never a button fill).
No neon, no saturated colours, no decorative gradients, no extra accent colours.

## 1. Colour tokens (exact – set in `frontend/src/styles/_tokens.scss`)

| Token | Value | Use |
|---|---|---|
| `--ff-primary` | `#766176` | Muted plum: active nav marker, icons, toggles, progress, chart highlight, focus ring |
| `--ff-primary-strong` | `#766176` | Same as primary: plum is dark enough for white text (5.6:1), so filled buttons use it as is; hover `#634F63` |
| `--ff-accent-soft` | `#C8B5C5` | Soft mauve – supporting touches only: selected filter-chip border, progress on the dark feature card, chart secondary series, decorative dividers. Never for text, never for a button fill |
| `--ff-primary-ink` | `#5A475A` | Plum text on plum-soft backgrounds (active nav label, plum badges) |
| `--ff-primary-soft` | `#F1EAF0` | Active nav background, selected rows/chips, plum badge background |
| `--ff-bg` | `#F7F3EF` | Cream page background |
| `--ff-bg-2` | `#EEE8ED` | Secondary background: sidebar, table header, filter bar, inset panels, track of bars |
| `--ff-surface` | `#FFFFFF` | Cards, dialogs, menus, inputs |
| `--ff-text` | `#38313A` | Dark charcoal: body text, headings, the one dark "feature" card |
| `--ff-text-muted` | `#79717B` | Secondary text, labels, hints, table headers |
| `--ff-border` | `#E6DEE6` | Every border and divider (1px) |

Contrast notes (measured): charcoal on cream 11.4:1 · white on `#766176` **5.6:1** (buttons can use the exact plum) · charcoal on mauve 6.5:1
· muted `#79717B` is 4.7:1 on white and 4.3:1 on cream – on the cream background use it only for secondary text ≥ 13px, never for the only
copy of important information.

## 2. Status colours – muted, always icon + text, never colour alone

| Job status (label) | Text | Background | Icon |
|---|---|---|---|
| Created ("Unassigned") | `#635B65` | `#EEE8ED` | `inbox` |
| Assigned | `#4B5F6B` | `#E8ECEE` | `person` |
| Started ("In progress") | `#7A5A22` | `#F4E9D3` | `play_circle` |
| Completed | `#4E6A48` | `#E7EDE3` | `check_circle` |
| Failed | `#9A3F33` | `#F6E2DD` | `cancel` |
| Overdue (extra flag) | `#9A3F33` | transparent, 1px `#EBC8C0` border | `schedule` |

Generic badges use the same five tones: Approved/Complete = muted green (not the brand plum, so "done" stays distinct), Pending = ochre, Rejected = brick, Incomplete/Draft = neutral, Info = slate.
The solid versions (for bars, schedule blocks, map pins) are: created `#A9A1AB`, assigned `#8B9AA3`, started `#C9A562`,
completed `#8FA388`, failed `#B86A5E`. Priorities: Urgent = brick badge, High = ochre badge, Normal = plain text, Low = muted outline.
Status is still drawn **only** by `<app-status-chip>` / `<app-priority-badge>`; the colours live in tokens.

## 3. Type, shape, depth

- Font Inter (fallback Roboto, system-ui), base 16px, `font-variant-numeric: tabular-nums` for figures.
- Page title 24px/600, letter-spacing -0.01em · section/card title 16px/600 · body 15px · labels 13–14px/500 ·
  KPI figure 32–36px/600 charcoal (the decimals/denominator in muted, smaller) · table header 12px/600 uppercase muted, 0.04em.
- Radius: cards & dialogs **16px**, inputs & buttons **10px**, badges/chips/segmented controls **999px** (pill).
- Shadow: cards `0 1px 2px rgba(41,47,45,.04), 0 2px 8px rgba(41,47,45,.04)`; menus/dialogs `0 12px 32px rgba(41,47,45,.12)`.
  Borders do most of the work; shadows stay barely visible. Hover on clickable cards: border darkens to `#D9CFD8`, no jumping.
- Spacing 4 / 8 / 12 / 16 / 24 / 32 only. Card padding 24px (16px on phones). Grid gaps 16px (24px between sections).
- Icons: Material Symbols **Outlined**, weight 400, 20px in lists/nav, 24px in bars. One style everywhere.

## 4. Office layout

- **Sidebar** (`layout/office-shell`): 248px, background `--ff-bg-2`, no hard divider (1px `--ff-border` on the right).
  Brand row 64px: 36px plum-filled rounded square with the `route` icon + "FieldForce" 17px/600.
  Nav items 44px tall, 10px radius, 12px horizontal padding, 4px gap, label 15px/500 muted-charcoal, icon muted.
  Hover: `rgba(255,255,255,.6)` background. **Active:** `--ff-primary-soft` background, `--ff-primary-ink` label/600, plum icon.
  Small uppercase group captions ("Planning", "Records") in muted 11px. Below 1024px it becomes an overlay drawer.
- **Top bar**: cream, 64px, no shadow, 1px bottom border; page title left; right side: user chip (avatar 34px plum-soft with
  ink initials, name + role) opening the existing menu. Do **not** add search or notification buttons that have no feature behind them.
- Content: max-width 1400px, padding 24px (16px < 760px).

## 5. Components

- **Buttons**: primary = filled `--ff-primary-strong`, white text, 40px (48px on field screens), hover `#634F63`.
  Secondary = white with 1px `--ff-border`, charcoal text, hover `--ff-bg-2`. Text button = plum text. Destructive = brick text
  `#9A3F33`/outline, always with confirm dialog. One primary button per view.
- **KPI cards**: white, 16px radius, label first (14px/500 muted), then the figure, then a one-line hint or a thin 6px plum progress
  track on `--ff-bg-2`. Icon in a 36px `--ff-bg-2` rounded square, icon tinted with the status tone. Alert state = brick text for the
  figure + brick hairline border, never a coloured card fill. One optional charcoal "feature" card per page (white text) for the hero figure.
- **Charts / bars**: plum for the main series, `--ff-bg-2` for tracks and "remaining", the muted solid status colours for stacked parts,
  gridlines `--ff-border`, labels muted 12px. No gradients, no 3D, no more than four colours in one chart.
- **Tables**: card with no padding; filter bar on `--ff-surface` with bottom border; header row `--ff-bg-2`, 44px, uppercase muted;
  rows 60px, 1px `--ff-border` separators, hover `#FCFAF9`, selected `--ff-primary-soft`; numbers right-aligned; actions as icon buttons
  revealed on all devices (no hover-only). Paginator 52px, muted, on white. Horizontal scroll inside the card on small screens.
- **Search & filters**: outlined fields 44px with leading search icon, white background, 10px radius; filter chips as pills
  (unselected white + border, selected plum-soft + ink text + check).
- **Forms**: Material outlined appearance; label 14px; field border `#DDD3DC`, hover `#C2B6C1`, focus 2px plum; error `#9A3F33` text under
  the field (server errors too, via `applyServerErrors`). 16px between fields, two columns ≥ 760px. Dialog: 16px radius, 24px padding,
  title 20px/600, actions right-aligned (secondary then primary).
- **Snackbars**: charcoal background, white text, mauve action (success) / brick-tinted action (error).
- **Empty/loading/error** (`app-state-view`): muted icon in a 56px `--ff-bg-2` circle, title charcoal, text muted, plum action.

## 6. Field layout (phone, 375px, one-handed)

Cream page, white job cards (16px radius, 16px padding, whole card tappable), top bar cream with the duty switch as a pill
(off = white/border "Off duty", on = plum filled "On duty", text always visible). Sticky bottom action bar: white with top
border, full-width 52px primary button. Status chips the same as office. Inputs 48px, labels above.

## 7. Where to apply it in this codebase (rollout order)

1. `styles/_tokens.scss` – replace values with section 1–2 tokens (keep existing variable names, add the new ones).
2. `styles.scss` – Material `theme-overrides` (primary/surface/background/outline/error), global Material component tokens
   (buttons, form fields, table, paginator, chips, dialog, menu, snackbar radius/colours), `.ff-card`, `.ff-pill*`, pins, snackbars.
3. `layout/office-shell/*` and `layout/field-shell/*` – sidebar, top bar, field bar.
4. Shared: `shared/ui/status-chip`, `state-view`, `page-header`, `list-page.scss`, `confirm-dialog`, `shared/map/map.utils.ts` pin colours.
5. Each page's own `styles:`/`.scss` (dashboard, schedule, jobs, live map, customers, sites, staff, field today/job/report, login, status)
   – remove hard-coded colours (e.g. `#fffafa`, `#fff3e0`, `#9a3412`) in favour of tokens.

Rules while restyling: change templates' markup only for layout/classes; never touch signals, API calls, event handlers, routes,
form controls or validators; keep every field, button and nav item; `npx ng build` must pass; check 375px, 768px, 1280px.
