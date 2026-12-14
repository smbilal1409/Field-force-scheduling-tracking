---
name: ui-design-system
description: FieldForce visual language – Material theme, colours, status/priority colours, typography, spacing, shared components, office and field layouts, accessibility rules. Use whenever creating or styling any screen or component.
---

# FieldForce design system

The brief marks how the product *feels*: one set of colours, one button style, one way of showing status, readable, thumb-friendly.

The design uses indigo, slate neutrals and a teal accent. Use the semantic ink and soft-background variables for status labels and the solid variants for markers.

## Tokens (`src/styles/_tokens.scss`, exposed as CSS variables)
Current values, typography, elevation and motion rules live in the **Professional-UI-UX-Design** skill (`.claude/skills/Professional-UI-UX-Design/SKILL.md`) – read it before styling anything.
- Primary: indigo `#4F46E5` · Accent: teal `#0D9488` · Warn: `#DC2626`
- Surface `#FFFFFF`, background `#F5F6FA`, border `#E4E7EF`, text `#0F172A`, muted text `#526075` (≥ 4.5:1 on white)
- Radius 16px cards, 10px inputs/buttons, 20px dialogs · Shadows: `--ff-shadow-card` / `-raised` / `-overlay`
- Spacing: 4 / 8 / 12 / 16 / 24 / 32 px only
- Fonts: Plus Jakarta Sans for headings, Inter for body (fallback Roboto, system-ui). Base 16px; labels 14px minimum; page title 22–28px/800; section title 17–18px/700.

## Status & priority – only via shared components
| Job status | Colour | Icon |
|---|---|---|
| Created (unassigned) | slate `#64748B` | `inbox` |
| Assigned | blue `#2563EB` | `person` |
| Started | amber `#F59E0B` | `play_circle` |
| Completed | green `#16A34A` | `check_circle` |
| Failed | red `#DC2626` | `cancel` |

`<app-status-chip [status]>` and `<app-priority-badge [priority]>` – never hand-style a status anywhere else. Same colours in the day/week view blocks and map markers.

## Buttons
- One primary filled button per view/dialog (the main action). Secondary = outlined/stroked. Destructive = warn colour **and** a confirm dialog. Icon buttons always have `aria-label` + tooltip.

## Shared components (`shared/ui`)
`app-page-header` (title, subtitle, actions slot) · `app-state-view` (loading skeleton, empty with icon/title/text/action, error with Retry) · `app-status-chip` · `app-priority-badge` · `app-confirm-dialog` · `app-conflict-dialog` · `NotificationService` (success/error snackbars, 3s, bottom-center on phone) · `app-avatar` (initials).

## Office layout (desktop/tablet)
- Dark navy `mat-sidenav` (264px, collapsible to icons < 1024px; overlay on phones): Dashboard, Schedule, Jobs, Live map, Customers, Sites, Staff (Admin/Planner), with active highlight.
- Top toolbar: app name + logo mark, page title, user menu (name, role, logout).
- Content max-width 1400px, padding 24px. Lists = Material tables with search box, filters as chips/selects above, paginator below. Create/edit in dialogs (simple) or side drawer (job detail).

## Field layout (phone, one-handed)
- Top app bar: today's date, **duty toggle** (clear on/off text, not just colour), sync badge.
- Content: cards with 16px padding, 12px gap. Whole card is the tap target.
- **Sticky bottom action bar** for the main action (Start / Complete / Submit report), full width, 52px tall. Secondary actions (Mark failed) as outlined button beside it or in a bottom sheet.
- Inputs 48px tall, labels above, numeric/email keyboards via `inputmode`. Bottom sheets instead of dialogs.
- No hover-only interactions. Nothing important within 16px of screen edges.

## Accessibility & polish
- Contrast ≥ 4.5:1, visible focus ring, form labels always, icons never alone for meaning.
- Empty states are friendly and suggest the next action. Errors say what happened and what to do.
- Skeleton loaders for lists/cards; spinner only inside buttons.
- Dates: "Mon 7 Dec", times 24h "09:00–11:00", relative "5 min ago" for last seen.
