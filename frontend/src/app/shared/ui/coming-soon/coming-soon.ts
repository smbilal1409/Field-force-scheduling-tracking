import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Placeholder for screens of later modules, so navigation works while the app is being built. */
@Component({
  selector: 'app-coming-soon',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ff-card cs">
      <mat-icon>{{ icon() }}</mat-icon>
      <h2>{{ heading() }}</h2>
      <p class="ff-muted">This screen is built in module {{ module() }} of the plan.</p>
    </div>
  `,
  styles: `
    .cs { display: grid; justify-items: center; gap: var(--ff-space-2); text-align: center; padding: var(--ff-space-6); }
    mat-icon { font-size: 44px; width: 44px; height: 44px; color: var(--ff-primary); }
    h2 { font-size: 18px; font-weight: 600; }
    p { margin: 0; }
  `,
})
export class ComingSoon {
  // filled from route data via withComponentInputBinding()
  readonly heading = input('Coming soon');
  readonly module = input('—');
  readonly icon = input('construction');
}
