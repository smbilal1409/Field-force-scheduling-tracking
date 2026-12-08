# Component recipes

Copy these into a component's `styles` block and adapt the class names. All values come from tokens.

## Hero banner (dashboard / landing)

```scss
.hero {
  position: relative; overflow: hidden;
  padding: var(--ff-space-6); border-radius: 20px; color: #fff;
  background:
    radial-gradient(60% 120% at 100% 0%, rgba(45, 212, 191, .35), transparent 60%),
    radial-gradient(50% 90% at 0% 100%, rgba(165, 180, 252, .35), transparent 60%),
    linear-gradient(135deg, #312e81 0%, #4338ca 55%, #4f46e5 100%);
  box-shadow: 0 18px 40px -18px rgba(67, 56, 202, .65);
}
.hero::after { /* faint grid that fades in from the right */
  content: ''; position: absolute; inset: 0; pointer-events: none;
  background-image: linear-gradient(rgba(255,255,255,.06) 1px, transparent 1px),
                    linear-gradient(90deg, rgba(255,255,255,.06) 1px, transparent 1px);
  background-size: 36px 36px; mask-image: linear-gradient(90deg, transparent 30%, #000 100%);
}
.hero > * { position: relative; z-index: 1; }
.hero p { color: rgba(255,255,255,.82); }
```

Eyebrow pill on dark: `background: rgba(255,255,255,.14); box-shadow: inset 0 0 0 1px rgba(255,255,255,.18); border-radius: 999px;`

## KPI card

```html
<a class="ff-card kpi" style="--k: var(--ff-status-completed)">
  <span class="kpi__icon"><mat-icon>check_circle</mat-icon></span>
  <span class="kpi__value">12</span>
  <span class="kpi__label">Completed today</span>
</a>
```

```scss
.kpi { position: relative; overflow: hidden; display: grid; gap: var(--ff-space-1); color: inherit; text-decoration: none;
       animation: ff-fade-up var(--ff-dur-slow) var(--ff-ease) both; }
.kpi::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 3px; background: var(--k, var(--ff-primary)); }
.kpi__icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px;
             background: color-mix(in srgb, var(--k) 12%, white); color: var(--k);
             transition: transform var(--ff-dur) var(--ff-ease); }
.kpi:hover .kpi__icon { transform: scale(1.06) rotate(-4deg); }
.kpi__value { font-family: var(--ff-font-display); font-size: 36px; font-weight: 800; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
```

## Tinted chip

```scss
.chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; border-radius: 999px;
        font-size: 13px; font-weight: 600; color: var(--c);
        background: color-mix(in srgb, var(--c) 11%, white);
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 22%, transparent); }
```

## Empty state tile

```scss
.badge { display: grid; place-items: center; width: 72px; height: 72px; border-radius: 22px;
         background: linear-gradient(145deg, var(--ff-primary-soft), #f5f3ff); color: var(--ff-primary);
         box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ff-primary) 14%, transparent); }
.badge mat-icon { font-size: 34px; width: 34px; height: 34px; }
```

## Frosted toolbar / sticky action bar

```scss
.frosted {
  background: color-mix(in srgb, var(--ff-surface) 85%, transparent);
  backdrop-filter: saturate(180%) blur(14px);
  -webkit-backdrop-filter: saturate(180%) blur(14px);
  border-top: 1px solid var(--ff-border);           /* border-bottom for top bars */
  box-shadow: 0 -10px 30px -12px rgba(15, 23, 42, .18);
}
.actionbar button { height: 54px; white-space: nowrap; padding-inline: 12px; border-radius: 14px; }
```

## Interactive list row / field card

```scss
.row { border-radius: 12px; transition: background-color var(--ff-dur-fast) var(--ff-ease); }
.row:hover { background: var(--ff-surface-2); }
.card:active { transform: scale(.985); }
@media (hover: hover) { .card:hover { box-shadow: var(--ff-shadow-raised); } }
```

## Staggered entrance

```scss
.item { animation: ff-fade-up var(--ff-dur-slow) var(--ff-ease) both; }
.item:nth-child(2) { animation-delay: 40ms; }
.item:nth-child(3) { animation-delay: 80ms; }
.item:nth-child(n+4) { animation-delay: 120ms; }
```

## Live status dot

```scss
.live::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--ff-status-completed);
                animation: pulse 2s ease-in-out infinite; }
@keyframes pulse { 0%,100% { box-shadow: 0 0 0 0 rgba(22,163,74,.45); } 50% { box-shadow: 0 0 0 6px rgba(22,163,74,0); } }
```
