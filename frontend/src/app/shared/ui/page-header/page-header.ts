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
    h2 { font-size: 24px; font-weight: 600; letter-spacing: -0.01em; color: var(--ff-text); }
    p { margin: var(--ff-space-1) 0 0; font-size: 15px; }
    .ph__actions { display: flex; gap: var(--ff-space-2); flex-wrap: wrap; }
  `,
})
export class PageHeader {
  readonly heading = input.required<string>();
  readonly subtitle = input<string>();
}
