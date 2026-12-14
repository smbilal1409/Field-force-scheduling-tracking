import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

export type LoadState = 'loading' | 'ready' | 'error';

/**
 * The brief requires every data screen to handle loading, empty and failed states.
 * Wrap the content of a data screen in <app-state-view> and it shows the right one.
 */
@Component({
  selector: 'app-state-view',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (state()) {
      @case ('loading') {
        <div class="sv sv--loading" role="status" aria-live="polite">
          <div class="sk" aria-hidden="true">
            <span class="sk__line sk__line--lg"></span>
            <span class="sk__line"></span>
            <span class="sk__line sk__line--sm"></span>
          </div>
          <p class="ff-muted sv__loading-text"><mat-spinner diameter="18" /> {{ loadingText() }}</p>
        </div>
      }
      @case ('error') {
        <div class="sv" role="alert">
          <span class="sv__badge sv__badge--error"><mat-icon>cloud_off</mat-icon></span>
          <h3>{{ errorTitle() }}</h3>
          <p class="ff-muted">{{ error() }}</p>
          <button mat-flat-button (click)="retry.emit()"><mat-icon>refresh</mat-icon> Try again</button>
        </div>
      }
      @default {
        @if (empty()) {
          <div class="sv">
            <span class="sv__badge"><mat-icon>{{ emptyIcon() }}</mat-icon></span>
            <h3>{{ emptyTitle() }}</h3>
            @if (emptyText()) { <p class="ff-muted">{{ emptyText() }}</p> }
            <ng-content select="[empty-action]" />
          </div>
        } @else {
          <ng-content />
        }
      }
    }
  `,
  styles: `
    .sv {
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: var(--ff-space-2); padding: var(--ff-space-6) var(--ff-space-4); text-align: center; min-height: 240px;
      animation: ff-fade-in var(--ff-dur) var(--ff-ease) both;
    }
    .sv h3 { font-size: 18px; font-weight: 700; margin-top: var(--ff-space-2); }
    .sv p { margin: 0 0 var(--ff-space-2); max-width: 420px; }
    .sv__badge {
      display: grid; place-items: center; width: 72px; height: 72px; border-radius: 22px;
      background: linear-gradient(145deg, var(--ff-primary-soft), #f5f3ff);
      color: var(--ff-primary); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ff-primary) 14%, transparent);
    }
    .sv__badge mat-icon { font-size: 34px; width: 34px; height: 34px; }
    .sv__badge--error { background: linear-gradient(145deg, var(--ff-danger-soft), #fff5f5); color: var(--ff-warn);
      box-shadow: inset 0 0 0 1px rgba(220, 38, 38, .14); }
    .sv--loading { gap: var(--ff-space-4); }
    .sk { display: grid; gap: 12px; width: min(420px, 100%); }
    .sk__line { display: block; height: 14px; border-radius: 8px;
      background: linear-gradient(90deg, #eceff5 0%, #f6f7fb 40%, #eceff5 80%); background-size: 200% 100%;
      animation: sv-shimmer 1.3s linear infinite; }
    .sk__line--lg { height: 22px; width: 70%; justify-self: center; }
    .sk__line--sm { width: 55%; justify-self: center; }
    .sv__loading-text { display: inline-flex; align-items: center; gap: var(--ff-space-2); font-size: 14px; }
    @keyframes sv-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
  `,
})
export class StateView {
  readonly state = input.required<LoadState>();
  readonly empty = input(false);
  readonly error = input<string | null>(null);
  readonly loadingText = input('Loading…');
  readonly errorTitle = input('Could not load this');
  readonly emptyIcon = input('inbox');
  readonly emptyTitle = input('Nothing here yet');
  readonly emptyText = input<string | null>(null);
  readonly retry = output<void>();
}
