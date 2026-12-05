import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/auth/auth.service';

/** Field landing page. Today's ordered job list arrives in M07. */
@Component({
  selector: 'app-today-page',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="hello">Hi {{ firstName() }} 👋</h2>
    <div class="ff-card empty">
      <mat-icon>assignment</mat-icon>
      <h3>Your jobs for today</h3>
      <p class="ff-muted">Your list of today's jobs, in the order to do them, appears here (module M07).</p>
    </div>
  `,
  styles: `
    .hello { font-size: 22px; font-weight: 700; margin-bottom: var(--ff-space-4); }
    .empty { display: grid; justify-items: center; text-align: center; gap: var(--ff-space-2); }
    .empty mat-icon { font-size: 44px; width: 44px; height: 44px; color: var(--ff-primary); }
    .empty h3 { font-size: 18px; font-weight: 600; }
    .empty p { margin: 0; }
  `,
})
export class TodayPage {
  private readonly auth = inject(AuthService);
  protected readonly firstName = computed(() => this.auth.user()?.fullName.split(' ')[0] ?? '');
}
