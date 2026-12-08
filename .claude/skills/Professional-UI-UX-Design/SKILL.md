---
name: professional-ui-ux-design
description: Professional-UI-UX-Design – the premium FieldForce visual system (indigo/teal palette, Plus Jakarta Sans + Inter, dark sidebar, frosted bars, layered shadows, motion rules) and a step-by-step method for redesigning or polishing any screen without touching behaviour. Use whenever restyling, redesigning, polishing or reviewing the look of any page, component, dialog or layout in this repo, or when the user asks for a "modern", "premium" or "professional" UI.
---

# Professional UI/UX Design – FieldForce

This skill holds the design language introduced in the UI redesign and the rules for extending it.
It complements `ui-design-system` (status colours, shared components, layout rules from the brief) –
where the two overlap, **the token values here win**.

Reference files:
- `references/components.md` – copy-ready recipes (hero banner, KPI card, list card, empty state, frosted bar, sticky action bar).
- `references/checklist.md` – the review checklist to run before presenting any UI change.

---

## 1. Ground rules (never break these)

1. **Style only.** Do not change TypeScript logic, services, API calls, routes, guards, form validation, models or backend code. Template edits are limited to wrapper elements, classes, icons and copy decoration (e.g. an `<span class="accent">`). Never remove a feature or replace real content with placeholder text.
2. **Tokens, not hex.** Every colour, radius, shadow, duration comes from `frontend/src/styles/_tokens.scss` (`var(--ff-…)`). The only hard-coded colours allowed are white/rgba overlays on dark or gradient surfaces, and Leaflet options that cannot read CSS variables.
3. **Keep the brief's non-negotiables:** `<app-state-view>` for loading/empty/error, status only via `<app-status-chip>`, one primary button per view, confirm on destructive actions, field screens one-handed at 375px.
4. **Accessibility is part of "premium":** text contrast ≥ 4.5:1, visible focus ring, labels on every input, icons never alone for meaning, `prefers-reduced-motion` respected (global rule already in `styles.scss`).

## 2. Colour system

| Role | Token | Value |
|---|---|---|
| Primary (brand) | `--ff-primary` | `#4F46E5` indigo |
| Primary hover/strong | `--ff-primary-strong` | `#4338CA` |
| Primary deep (text on soft) | `--ff-primary-deep` | `#312E81` |
| Primary soft (tints, active rows) | `--ff-primary-soft` | `#EEF2FF` |
| Focus ring | `--ff-primary-ring` | indigo @ 18% |
| Accent | `--ff-accent` / `--ff-accent-soft` | `#0D9488` teal / `#CCFBF1` |
| Brand gradient | `--ff-gradient-brand` | indigo → violet → teal, 135° |
| Background | `--ff-bg` | `#F5F6FA` |
| Surface / subtle surface | `--ff-surface` / `--ff-surface-2` | `#FFFFFF` / `#F8FAFC` |
| Border / strong border | `--ff-border` / `--ff-border-strong` | `#E4E7EF` / `#CFD5E1` |
| Text / muted text | `--ff-text` / `--ff-text-muted` | `#0F172A` / `#526075` (5.9:1) |
| Sidebar | `--ff-nav-bg`, `--ff-nav-bg-2`, `--ff-nav-text`, `--ff-nav-active` | navy `#0F1530`→`#171D42`, text `#C7CBE0` |
| Success / warning / danger | `--ff-success(-soft)`, `--ff-warning(-soft)`, `--ff-warn`, `--ff-danger-soft` | green / amber / red |
| Job status | `--ff-status-created/assigned/started/completed/failed` | slate / blue / amber / green / red |

Usage rules:
- Large brand moments (login panel, dashboard hero, field app bar) use a **deep indigo gradient** with two soft radial glows (indigo top-left, teal bottom-right) and optionally a faint 36–44px grid masked to fade out.
- Tinted chips/badges: background = colour mixed ~11% with white, text = the full colour, plus a 1px inset ring at ~22% (`box-shadow: inset 0 0 0 1px color-mix(...)`).
- Never use colour alone for meaning – pair with an icon or text.

## 3. Typography

- **Display font:** `Plus Jakarta Sans` 600/700/800 → `var(--ff-font-display)`. All `h1–h4` use it automatically (global rule).
- **Body font:** `Inter` 400–700 → `var(--ff-font)`. Body 15–16px, line-height 1.55.
- Scale: page title `clamp(22px, 2.2vw, 28px)` / 800 / `-0.025em`; hero title up to 32–44px / 800 / `-0.03em`; section title 17–18px / 700; KPI numbers 36px / 800 display font, `tabular-nums`; labels 14px; captions 12–13px; never below 12px.
- Uppercase only for tiny labels (table headers, nav section labels): 11–12px, 600–700, letter-spacing `0.06–0.12em`, muted colour.
- Gradient text only for a single accent phrase on dark backgrounds (`background-clip: text`).

## 4. Spacing, shape & elevation

- Spacing scale: **4 / 8 / 12 / 16 / 24 / 32** (`--ff-space-1…6`). Page padding 32px desktop / 16px phone. Card padding 24px (16px on field cards). Gaps between cards 16px.
- Radius: cards `16px` (`--ff-radius-card`), controls/buttons `10px` (`--ff-radius-control`), dialogs `20px`, hero banners 20px, login card 24px, pills `999px`, icon tiles 10–14px.
- Elevation: `--ff-shadow-card` (resting), `--ff-shadow-raised` (hover, menus, popovers), `--ff-shadow-overlay` (dialogs, sheets, snackbars), `--ff-shadow-brand` (primary CTA hover / brand marks). Prefer border + soft shadow over heavy shadows.

## 5. Layout patterns

- **Office shell:** dark navy gradient sidebar (264px) with brand mark (gradient tile), uppercase section label, nav items 46px tall with a 4px indigo indicator bar that grows on the active item, user card pinned at the bottom with sign-out. Toolbar is **frosted** (surface @ 82% + `backdrop-filter: saturate(180%) blur(14px)`), 68px, breadcrumb `FieldForce › Page`.
- **Field shell:** gradient app bar 64px, glassy duty toggle (white @ 14% + inset ring), content max 640px, frosted sticky bottom action bar.
- **Page header:** `<app-page-header>`; actions stretch full width on phones.
- **Dashboards:** hero banner → KPI grid `repeat(auto-fit, minmax(220px, 1fr))` → two-column panels (`1.3fr 1fr`, single column < 1024px).
- **Lists:** card with gradient filter bar, tinted table header, 64px rows with soft indigo hover, paginator separated by a border.
- Breakpoints: 600px (phone), 760px (hide secondary columns), 960px (login split), 1024px (sidebar becomes overlay).

## 6. Component styling

- **Buttons:** radius 10px, weight 600. Filled primary lifts 1px with `--ff-shadow-brand` on hover and scales to 0.985 on press. Outlined: white background, indigo-tinted border + `--ff-primary-soft` fill on hover. One primary per view. Hero CTA on dark: white filled button with indigo label; secondary = translucent outlined.
- **Form fields:** outlined, 10px radius, white fill, 4px `--ff-primary-ring` focus halo (red halo when invalid). Labels always visible; errors under the field.
- **Cards:** `.ff-card`; interactive cards (`a.ff-card`, `.ff-card--interactive`) lift 2px with `--ff-shadow-raised` and an indigo-tinted border on hover.
- **KPI cards:** 3px coloured top strip matching the metric, 44px icon tile that rotates/scales slightly on hover, big display number, muted hint.
- **Empty / error states:** 72px rounded icon tile with soft gradient (indigo for empty, red for error), bold title, one helpful sentence, one action.
- **Loading:** shimmer skeleton bars + small inline spinner with text (no lone big spinners).
- **Menus/selects:** 14px radius, 1px border, raised shadow, 44px items with 8px inner radius, scale-in animation.
- **Dialogs:** 20px radius, overlay shadow, blurred dark backdrop (`rgba(15,21,48,.42)` + `blur(3px)`), display-font title. Side panel dialogs round only the left edge.
- **Avatars:** brand gradient with white initials in chrome (toolbar, sidebar); soft indigo gradient with indigo initials in content lists.
- **Status chip / priority badge:** tinted + inset ring; Urgent uses a red gradient with a small red glow.

## 7. Motion

- Easing `--ff-ease` = `cubic-bezier(.2,.8,.2,1)`; durations `--ff-dur-fast` 150ms (hover colour), `--ff-dur` 240ms (lift, shadow), `--ff-dur-slow` 420ms (entrances).
- Global keyframes in `styles.scss`: `ff-fade-up` (10px rise + fade), `ff-fade-in`, `ff-scale-in` (dialogs, menus). Use them by name from component styles – don't redefine.
- Route transitions: the `<main>` of each shell has class `ff-route-enter`; every routed page fades up on entry.
- Stagger lists/cards by 40–50ms per item, cap at ~150ms total.
- Only animate `opacity` and `transform` (plus colour/shadow on hover). No layout-shifting animations, no infinite motion except tiny status pulses and the login background orb.
- Hover effects only behind `@media (hover: hover)` on field screens; always give a pressed (`:active`) state for touch.

## 8. Redesign workflow (follow in order)

1. **Inspect** – read `_tokens.scss`, `styles.scss`, the shell for the area, and the page's template + styles. Note which classes are global vs component-scoped.
2. **Tokens first** – if the change is systemic (colour, radius, shadow), change the token and let it cascade; keep token names stable so existing pages keep working.
3. **Global polish** – Material overrides go in `styles.scss` via `mat.theme-overrides` (system colours) and `--mat-*` CSS custom properties (shapes, weights). Unknown custom properties are harmless; unknown keys in `mat.*-overrides()` mixins break the build – prefer the CSS variables.
4. **Component styles** – edit only the `styles`/`.scss` block; keep template changes to wrappers/classes. Search for leftover hard-coded colours (`grep -rn "#[0-9a-fA-F]\{6\}"`) and map them to tokens.
5. **Responsive pass** – check 375px, 768px, 1440px. Look for wrapped button labels, clipped text (`white-space: nowrap` leaking into empty states), tables without horizontal scroll, sticky bars covering content.
6. **Verify in the browser** – run the app (see `run` / `verify` skills; without local Node use the `node:22-alpine` container with `ng serve --poll`), sign in with each demo role, visit every page, open a dialog and a menu, check the console is clean, then run a production build.
7. **Report** – list modified files and any pre-existing issues fixed along the way.

## 9. Anti-patterns

- Generic flat Material blue, default grey toolbars, unstyled tables.
- More than one gradient competing on a screen (hero OR app bar, not every card).
- Shadows darker than `--ff-shadow-raised` on resting elements.
- Text on gradients below 4.5:1 – keep body text on gradients at `rgba(255,255,255,.82)` or brighter.
- `!important` except to beat Material's internal specificity.
- Changing behaviour, routes or API calls "while you're in there".
