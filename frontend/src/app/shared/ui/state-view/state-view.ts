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
        <div class="sv" role="status" aria-live="polite">
          <mat-spinner diameter="40" />
          <p class="ff-muted">{{ loadingText() }}</p>
        </div>
      }
      @case ('error') {
        <div class="sv" role="alert">
          <mat-icon class="sv__icon sv__icon--error">cloud_off</mat-icon>
          <h3>{{ errorTitle() }}</h3>
          <p class="ff-muted">{{ error() }}</p>
          <button mat-flat-button (click)="retry.emit()"><mat-icon>refresh</mat-icon> Try again</button>
        </div>
      }
      @default {
        @if (empty()) {
          <div class="sv">
            <mat-icon class="sv__icon">{{ emptyIcon() }}</mat-icon>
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
      gap: var(--ff-space-2); padding: var(--ff-space-6) var(--ff-space-4); text-align: center; min-height: 220px;
    }
    .sv h3 { font-size: 17px; font-weight: 600; color: var(--ff-text); }
    .sv p { margin: 0 0 var(--ff-space-2); max-width: 420px; font-size: 15px; }
    .sv__icon {
      box-sizing: content-box; font-size: 28px; width: 28px; height: 28px; padding: 14px; margin-bottom: var(--ff-space-1);
      border-radius: 50%; background: var(--ff-bg-2); color: var(--ff-text-muted);
    }
    .sv__icon--error { background: var(--ff-danger-soft); color: var(--ff-warn); }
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
