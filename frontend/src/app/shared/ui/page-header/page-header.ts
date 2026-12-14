import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Title + subtitle on the left, page actions (projected) on the right. Same on every office page. */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ph">
      <div class="ph__text">
        <h2>{{ heading() }}</h2>
        @if (subtitle()) { <p class="ff-muted">{{ subtitle() }}</p> }
      </div>
      <div class="ph__actions"><ng-content /></div>
    </div>
  `,
  styles: `
    .ph { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--ff-space-4);
          flex-wrap: wrap; margin-bottom: var(--ff-space-5); }
    .ph__text { min-width: 0; }
    h2 { font-size: clamp(22px, 2.2vw, 28px); font-weight: 800; letter-spacing: -0.025em; }
    p { margin: var(--ff-space-1) 0 0; font-size: 15px; max-width: 640px; }
    .ph__actions { display: flex; gap: var(--ff-space-2); flex-wrap: wrap; }
    .ph__actions:empty { display: none; }
    @media (max-width: 599.98px) {
      .ph { align-items: stretch; }
      .ph__actions { width: 100%; }
    }
  `,
})
export class PageHeader {
  readonly heading = input.required<string>();
  readonly subtitle = input<string>();
}
