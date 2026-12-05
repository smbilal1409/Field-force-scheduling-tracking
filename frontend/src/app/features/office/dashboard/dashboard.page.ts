import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/auth/auth.service';

/** Office landing page. The live figures (completed, in progress, overdue, unassigned) arrive in M10. */
@Component({
  selector: 'app-dashboard-page',
  imports: [DatePipe, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="welcome">
      <h2>{{ greeting() }}, {{ firstName() }}</h2>
      <p class="ff-muted">{{ today | date: 'EEEE d MMMM y' }}</p>
    </section>

    <section class="kpis" aria-label="Today at a glance">
      @for (kpi of kpis; track kpi.label) {
        <div class="ff-card kpi">
          <span class="kpi__icon" [style.color]="kpi.color"><mat-icon>{{ kpi.icon }}</mat-icon></span>
          <span class="kpi__value">–</span>
          <span class="kpi__label">{{ kpi.label }}</span>
        </div>
      }
    </section>
    <p class="ff-muted note">Live figures are computed on the server in module M10.</p>
  `,
  styles: `
    .welcome h2 { font-size: 24px; font-weight: 700; letter-spacing: -0.01em; }
    .welcome p { margin: var(--ff-space-1) 0 var(--ff-space-5); }
    .kpis { display: grid; gap: var(--ff-space-4); grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
    .kpi { display: grid; gap: var(--ff-space-1); }
    .kpi__icon mat-icon { font-size: 28px; width: 28px; height: 28px; }
    .kpi__value { font-size: 32px; font-weight: 700; }
    .kpi__label { color: var(--ff-text-muted); font-weight: 500; }
    .note { font-size: 14px; margin-top: var(--ff-space-4); }
  `,
})
export class DashboardPage {
  private readonly auth = inject(AuthService);
  protected readonly today = new Date();

  protected readonly firstName = computed(() => this.auth.user()?.fullName.split(' ')[0] ?? '');
  protected readonly greeting = computed(() => {
    const h = this.today.getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  protected readonly kpis = [
    { label: 'Completed today', icon: 'check_circle', color: 'var(--ff-status-completed)' },
    { label: 'In progress', icon: 'play_circle', color: 'var(--ff-status-started)' },
    { label: 'Overdue', icon: 'schedule', color: 'var(--ff-status-failed)' },
    { label: 'Not assigned', icon: 'inbox', color: 'var(--ff-status-created)' },
  ];
}
