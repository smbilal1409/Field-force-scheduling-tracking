# UI review checklist

Run through this before presenting any UI change.

## Behaviour preserved
- [ ] No changes to services, API calls, routes, guards, validators, models or backend.
- [ ] Every button, link, menu item and form field that existed before still exists and still works.
- [ ] Real content and copy unchanged (decoration such as an accent span is fine).

## Visual consistency
- [ ] Only `var(--ff-…)` tokens for colour, radius, shadow and duration (`grep -rn "#[0-9a-fA-F]\{6\}" frontend/src/app` shows nothing new).
- [ ] Headings use the display font; body copy uses Inter; sizes follow the scale in SKILL.md §3.
- [ ] Spacing uses the 4/8/12/16/24/32 scale only.
- [ ] One primary button per view; status shown only through `<app-status-chip>`.

## States
- [ ] Loading (skeleton), empty (tile + message + action) and error (retry) all render.
- [ ] Hover, focus-visible and active/pressed states exist for every interactive element.
- [ ] Destructive actions still confirm; saves still show a snackbar.

## Responsive
- [ ] 375px: no horizontal page scroll, no wrapped/clipped button labels, sticky action bar doesn't cover content, tap targets ≥ 48px.
- [ ] 768px: sidebar is an overlay, toolbar crumb hides cleanly, forms stack.
- [ ] 1440px: content capped at 1400px, grids fill evenly.

## Accessibility
- [ ] Text contrast ≥ 4.5:1 (including on gradients).
- [ ] Focus ring visible on keyboard navigation.
- [ ] Icons that carry meaning have text or `aria-label`.
- [ ] Animations disabled under `prefers-reduced-motion` (global rule in `styles.scss`).

## Verification
- [ ] App runs; signed in as each demo role (Administrator, Planner, Field staff).
- [ ] Visited Dashboard, Schedule, Jobs, Live map, Customers, Sites, Staff, field Today/Job/Report, Login, Status.
- [ ] Opened at least one dialog, one menu and one side panel.
- [ ] Browser console has no errors.
- [ ] `npx ng build --configuration production` succeeds with no budget errors.
