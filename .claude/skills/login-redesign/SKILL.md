---
name: login-redesign
description: FieldForce login page redesign (layout only, Plum colours unchanged) – narrower left brand panel with one of three approved-candidate designs (LA steps, LB route illustration, LC minimal pattern), right side "Welcome back" card with demo role cards above the form, no visible demo password, no course/project footer. Use when changing features/auth/login/*. STATUS: IMPLEMENTED on dev_irha (8 Dec 2026) with left panel option LB (route drawing); preview kept in docs/design/login-redesign-preview.html.
---

# FieldForce – login page redesign (proposal)

Colours, type, radius and shadows come only from the `plum-theme` skill. This skill changes **layout and content
placement** of `frontend/src/app/features/auth/login/login.page.{html,scss}` only.

Preview: `docs/design/login-redesign-preview.html` (served by the `design-preview` entry in `.claude/launch.json`,
http://localhost:4310/login-redesign-preview.html). Pick one left-panel option (LA, LB or LC) before implementing.

## Page grid

- Desktop (≥ 960px): two columns, **left 40% / right 60%** (was 50/50). Left panel max-width 560px.
- Below 960px: the left panel is hidden; the card is centred on the cream page with the small brand row on top (as today).

## Right side – approved by the user (keep exactly)

Order inside the white card (440px wide, 32px padding, 16px radius):

1. Title **"Welcome back"** (26px/600) + muted line "Sign in to continue to FieldForce."
2. Divider caption **"Try a demo account"**, then three **role cards** in a row: Planner ("Plan & assign jobs"),
   Admin ("Staff & records"), Field staff ("Today's jobs"). Icon (plum) + label + one muted line.
   Clicking a card calls the existing `useDemo(account)`: it fills email and password and highlights the card.
3. Divider caption "or use your work email".
4. Email field, Password field (with show/hide), full-width primary **Sign in** button (48px).
5. Footer line: small green dot + "All systems running", linking to `/status`.

Removed from the page:
- The text "password Demo@123" – the demo password is **never shown** on the page. It stays only in the
  component's `demoAccounts` data so the role cards can fill the field (the password field stays masked).
- "DI-322 Web Technologies · Project 3" (left footer and any card footer).
- The old "Demo accounts" button row under the form.

## Left panel – three options (user picks one)

All options: background `--ff-bg-2` (soft mauve-grey, not the full plum fill), 1px `--ff-border` on the right, brand row
at the top (36px plum mark with `route` icon + "FieldForce"), **no fake people, no fake numbers, no tilted cards.**

| ID | Name | Content |
|---|---|---|
| LA | **Steps** | Headline "Plan the day. Track the field. Finish the job." (32px). Under it three steps on a thin vertical plum line: 1 Plan (calendar_month) "Build day and week schedules", 2 Track (location_on) "See staff on duty on the live map", 3 Report (task_alt) "Photos and customer signatures". Each step: 40px plum-soft icon circle, title 16px/600, one muted line. |
| LB | **Route illustration** | Short headline + one sentence, then an inline SVG illustration: a soft dashed route line curving across the panel with three map pins (plum, mauve, charcoal) and small rounded labels "Office", "Site", "Done". Pure decoration (`aria-hidden`), no data. |
| LC | **Minimal** | Large brand mark (64px) and wordmark, headline, one sentence, and a subtle dotted grid pattern (CSS `radial-gradient`, mauve at 35% opacity) filling the lower half of the panel. Quietest option. |

## Implementation rules (when the user approves)

- Branch `dev_irha`. Commit e.g. `feat(ui): redesign login layout (L-B)`.
- Only `login.page.html` / `login.page.scss` (and removing the visible password text). Keep `form`, validators,
  `submit()`, `useDemo()`, server-error mapping, error banner, spinner, `autocomplete` attributes and the `/status` link.
- Role cards are `<button type="button">` with `aria-pressed` for the selected one; whole card is the tap target (≥ 44px).
- Check 375px, 768px, 1280px; `npx ng build` passes; then `/verify`.
