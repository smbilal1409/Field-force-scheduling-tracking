import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { problemMessage } from '../../../core/api/problem';
import { AuthService } from '../../../core/auth/auth.service';
import { hhmm } from '../../../core/util/dates';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';

interface DashboardSummary {
  date: string;
  totalToday: number;
  completedToday: number;
  failedToday: number;
  inProgress: number;
  overdue: number;
  unassigned: number;
  onDuty: number;
  staff: { userId: number; fullName: string; isOnDuty: boolean; total: number; completed: number; failed: number; inProgress: number }[];
  overdueJobs: { id: number; title: string; scheduledDate: string; windowEnd: string; status: string; assignedUserName: string | null; siteName: string }[];
}

const REFRESH_MS = 30_000;

/**
 * Office home: "is the day going to plan?" at a glance. The numbers come from GET /api/dashboard/summary,
 * computed by SQL on the server (the brief forbids counting in Angular). Each card links to the jobs list
 * with the matching filter. Refreshes every 30 s.
 */
@Component({
  selector: 'app-dashboard-page',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, MatTooltipModule, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="welcome">
      <div class="welcome__text">
        <span class="welcome__eyebrow"><mat-icon>wb_sunny</mat-icon>{{ today | date: 'EEEE d MMMM y' }}</span>
        <h2>{{ greeting() }}, {{ firstName() }}</h2>
        <p>Here's how the field day is going
          @if (data()) { · {{ data()!.totalToday }} jobs today · {{ data()!.onDuty }} on duty now }</p>
      </div>
      <div class="actions">
        <a mat-stroked-button class="welcome__ghost" routerLink="/office/schedule"><mat-icon>calendar_month</mat-icon> Schedule</a>
        <a mat-flat-button class="welcome__cta" routerLink="/office/live-map"><mat-icon>map</mat-icon> Live map</a>
      </div>
    </section>

    <app-state-view [state]="state()" [error]="error()" (retry)="load()" loadingText="Loading today's figures…">
      @if (data(); as d) {
        <section class="kpis" aria-label="Today at a glance">
          <a class="ff-card kpi" routerLink="/office/jobs" [queryParams]="{ status: 'Completed', date: d.date }">
            <span class="kpi__icon" data-c="completed"><mat-icon>check_circle</mat-icon></span>
            <span class="kpi__value">{{ d.completedToday }}<small> / {{ d.totalToday }}</small></span>
            <span class="kpi__label">Completed today</span>
            <mat-progress-bar mode="determinate" [value]="pct(d.completedToday, d.totalToday)" aria-hidden="true" />
          </a>
          <a class="ff-card kpi" routerLink="/office/jobs" [queryParams]="{ status: 'Started' }">
            <span class="kpi__icon" data-c="started"><mat-icon>play_circle</mat-icon></span>
            <span class="kpi__value">{{ d.inProgress }}</span>
            <span class="kpi__label">In progress</span>
            <span class="kpi__hint ff-muted">Being worked on right now</span>
          </a>
          <a class="ff-card kpi" [class.kpi--alert]="d.overdue > 0" routerLink="/office/jobs" [queryParams]="{ overdue: true }">
            <span class="kpi__icon" data-c="overdue"><mat-icon>schedule</mat-icon></span>
            <span class="kpi__value">{{ d.overdue }}</span>
            <span class="kpi__label">Overdue</span>
            <span class="kpi__hint ff-muted">Time window passed, not finished</span>
          </a>
          <a class="ff-card kpi" [class.kpi--warn]="d.unassigned > 0" routerLink="/office/jobs" [queryParams]="{ unassigned: true }">
            <span class="kpi__icon" data-c="unassigned"><mat-icon>inbox</mat-icon></span>
            <span class="kpi__value">{{ d.unassigned }}</span>
            <span class="kpi__label">Not assigned yet</span>
            <span class="kpi__hint ff-muted">Today and upcoming</span>
          </a>
        </section>

        <div class="grid">
          <section class="ff-card panel" aria-labelledby="staff-title">
            <header><h3 id="staff-title">Field staff today</h3><a mat-button routerLink="/office/schedule">Open schedule</a></header>
            @if (d.staff.length === 0) {
              <p class="ff-muted">No active field staff.</p>
            } @else {
              <ul class="staff">
                @for (s of d.staff; track s.userId) {
                  <li>
                    <span class="avatar">{{ initials(s.fullName) }}<span class="duty" [class.duty--on]="s.isOnDuty" [matTooltip]="s.isOnDuty ? 'On duty' : 'Off duty'"></span></span>
                    <div class="staff__main">
                      <div class="staff__top">
                        <strong>{{ s.fullName }}</strong>
                        <span class="ff-muted small">{{ s.total === 0 ? 'No jobs today' : (s.completed + s.failed) + ' of ' + s.total + ' done' }}</span>
                      </div>
                      @if (s.total > 0) {
                        <div class="bar" role="img" [attr.aria-label]="s.completed + ' completed, ' + s.failed + ' failed, ' + s.inProgress + ' in progress of ' + s.total">
                          <span class="seg seg--done" [style.width.%]="pct(s.completed, s.total)"></span>
                          <span class="seg seg--fail" [style.width.%]="pct(s.failed, s.total)"></span>
                          <span class="seg seg--now" [style.width.%]="pct(s.inProgress, s.total)"></span>
                        </div>
                      }
                    </div>
                  </li>
                }
              </ul>
              <p class="legend ff-muted"><i class="seg--done"></i>Completed <i class="seg--fail"></i>Failed <i class="seg--now"></i>In progress <i class="rest"></i>To do</p>
            }
          </section>

          <section class="ff-card panel" aria-labelledby="overdue-title">
            <header><h3 id="overdue-title">Overdue jobs</h3>@if (d.overdue > 0) { <a mat-button routerLink="/office/jobs" [queryParams]="{ overdue: true }">See all</a> }</header>
            @if (d.overdueJobs.length === 0) {
              <div class="all-good"><mat-icon>verified</mat-icon><span>Nothing is overdue. The day is on track.</span></div>
            } @else {
              <ul class="overdue">
                @for (o of d.overdueJobs; track o.id) {
                  <li>
                    <div>
                      <strong>{{ o.title }}</strong>
                      <span class="ff-muted small">{{ o.siteName }} · {{ o.assignedUserName ?? 'Not assigned' }}</span>
                    </div>
                    <span class="late">{{ o.scheduledDate === d.date ? 'due ' + hhmm(o.windowEnd) : (o.scheduledDate | date: 'EEE d MMM') }}</span>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
        <p class="refresh ff-muted">Figures are calculated on the server · refreshed every 30 seconds · last update {{ updatedAt() | date: 'HH:mm:ss' }}</p>
      }
    </app-state-view>
  `,
  styles: `
    .welcome {
      position: relative; overflow: hidden;
      display: flex; justify-content: space-between; align-items: flex-end; gap: var(--ff-space-4); flex-wrap: wrap;
      margin-bottom: var(--ff-space-5); padding: var(--ff-space-6);
      border-radius: 20px; color: #fff;
      background:
        radial-gradient(60% 120% at 100% 0%, rgba(45, 212, 191, .35), transparent 60%),
        radial-gradient(50% 90% at 0% 100%, rgba(165, 180, 252, .35), transparent 60%),
        linear-gradient(135deg, #312e81 0%, #4338ca 55%, #4f46e5 100%);
      box-shadow: 0 18px 40px -18px rgba(67, 56, 202, .65);
    }
    .welcome::after {
      content: ''; position: absolute; inset: 0; pointer-events: none;
      background-image: linear-gradient(rgba(255,255,255,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.06) 1px, transparent 1px);
      background-size: 36px 36px; mask-image: linear-gradient(90deg, transparent 30%, #000 100%);
    }
    .welcome > * { position: relative; z-index: 1; }
    .welcome__eyebrow { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px 4px 8px; border-radius: 999px;
      background: rgba(255,255,255,.14); font-size: 13px; font-weight: 500; box-shadow: inset 0 0 0 1px rgba(255,255,255,.18); }
    .welcome__eyebrow mat-icon { font-size: 16px; width: 16px; height: 16px; color: #fde68a; }
    .welcome h2 { font-size: clamp(24px, 2.6vw, 32px); font-weight: 800; letter-spacing: -0.03em; margin-top: var(--ff-space-3); color: #fff; }
    .welcome p { margin: var(--ff-space-1) 0 0; color: rgba(255,255,255,.82); }
    .actions { display: flex; gap: var(--ff-space-2); flex-wrap: wrap; }
    .welcome__ghost { --mat-button-outlined-label-text-color: #fff; --mat-button-outlined-outline-color: rgba(255,255,255,.35);
      background: rgba(255,255,255,.08) !important; border-color: rgba(255,255,255,.35) !important; }
    .welcome__ghost:hover { background: rgba(255,255,255,.16) !important; }
    .welcome__cta { --mat-button-filled-container-color: #fff; --mat-button-filled-label-text-color: var(--ff-primary-strong); }
    @media (max-width: 599.98px) { .welcome { padding: var(--ff-space-5); } .actions, .actions a { flex: 1; } }

    .kpis { display: grid; gap: var(--ff-space-4); grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin-bottom: var(--ff-space-5); }
    .kpi { position: relative; overflow: hidden; display: grid; gap: var(--ff-space-1); text-decoration: none; color: inherit;
      animation: ff-fade-up var(--ff-dur-slow) var(--ff-ease) both; }
    .kpi:nth-child(2) { animation-delay: 50ms; } .kpi:nth-child(3) { animation-delay: 100ms; } .kpi:nth-child(4) { animation-delay: 150ms; }
    .kpi::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 3px; background: var(--k, var(--ff-primary)); opacity: .9; }
    .kpi:has([data-c=completed]) { --k: var(--ff-status-completed); }
    .kpi:has([data-c=started]) { --k: var(--ff-status-started); }
    .kpi:has([data-c=overdue]) { --k: var(--ff-status-failed); }
    .kpi:has([data-c=unassigned]) { --k: var(--ff-status-created); }
    .kpi:hover .kpi__icon { transform: scale(1.06) rotate(-4deg); }
    .kpi--alert { border-color: color-mix(in srgb, var(--ff-status-failed) 35%, white); background: linear-gradient(180deg, #fff 40%, #fff5f5 100%); }
    .kpi--warn { border-color: #f5d28a; background: linear-gradient(180deg, #fff 40%, #fffbeb 100%); }
    .kpi__icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; margin-bottom: var(--ff-space-2);
      transition: transform var(--ff-dur) var(--ff-ease); }
    .kpi__icon[data-c=completed] { background: var(--ff-success-soft); color: var(--ff-status-completed); }
    .kpi__icon[data-c=started] { background: var(--ff-warning-soft); color: var(--ff-warning); }
    .kpi__icon[data-c=overdue] { background: var(--ff-danger-soft); color: var(--ff-status-failed); }
    .kpi__icon[data-c=unassigned] { background: #eef1f6; color: var(--ff-status-created); }
    .kpi__value { font-family: var(--ff-font-display); font-size: 36px; font-weight: 800; line-height: 1.05; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
    .kpi__value small { font-size: 18px; color: var(--ff-text-muted); font-weight: 600; letter-spacing: 0; }
    .kpi__label { font-weight: 600; }
    .kpi__hint { font-size: 13px; }
    .kpi mat-progress-bar { margin-top: var(--ff-space-2); border-radius: 4px; --mat-progress-bar-active-indicator-color: var(--ff-status-completed); }

    .grid { display: grid; grid-template-columns: 1.3fr 1fr; gap: var(--ff-space-4); }
    @media (max-width: 1023.98px) { .grid { grid-template-columns: 1fr; } }
    .panel { animation: ff-fade-up var(--ff-dur-slow) var(--ff-ease) both 180ms; }
    .panel header { display: flex; justify-content: space-between; align-items: center; margin: calc(var(--ff-space-1) * -1) 0 var(--ff-space-4);
      padding-bottom: var(--ff-space-3); border-bottom: 1px solid var(--ff-border); }
    .panel h3 { font-size: 17px; font-weight: 700; }
    .staff, .overdue { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--ff-space-2); }
    .staff li { display: flex; gap: var(--ff-space-3); align-items: center; padding: var(--ff-space-2); margin: 0 calc(var(--ff-space-2) * -1);
      border-radius: 12px; transition: background-color var(--ff-dur-fast) var(--ff-ease); }
    .staff li:hover { background: var(--ff-surface-2); }
    .avatar { position: relative; display: grid; place-items: center; flex: 0 0 40px; height: 40px; border-radius: 50%;
      background: linear-gradient(145deg, var(--ff-primary-soft), #e0e7ff); color: var(--ff-primary-strong); font-weight: 700; font-size: 13px; }
    .duty { position: absolute; right: -1px; bottom: -1px; width: 13px; height: 13px; border-radius: 50%; border: 2px solid #fff; background: #c3c8d2; }
    .duty--on { background: var(--ff-success); box-shadow: 0 0 0 3px rgba(22, 163, 74, .18); }
    .staff__main { flex: 1; min-width: 0; }
    .staff__top { display: flex; justify-content: space-between; gap: var(--ff-space-2); }
    .small { font-size: 13px; }
    .bar { display: flex; height: 8px; margin-top: 8px; border-radius: 999px; overflow: hidden; background: #e9ecf3; }
    .seg { height: 100%; transition: width var(--ff-dur-slow) var(--ff-ease); }
    .seg--done { background: var(--ff-status-completed); }
    .seg--fail { background: var(--ff-status-failed); }
    .seg--now { background: var(--ff-status-started); }
    .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; font-size: 12px; margin: var(--ff-space-4) 0 0; }
    .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: -6px; }
    .legend .rest { background: #e9ecf3; }
    .overdue li { display: flex; justify-content: space-between; align-items: center; gap: var(--ff-space-3); padding: var(--ff-space-3);
      border-radius: 12px; border: 1px solid var(--ff-border); border-left: 3px solid var(--ff-status-failed);
      transition: box-shadow var(--ff-dur) var(--ff-ease); }
    .overdue li:hover { box-shadow: var(--ff-shadow-card); }
    .overdue li div { display: flex; flex-direction: column; min-width: 0; }
    .late { flex: 0 0 auto; padding: 2px 10px; border-radius: 999px; background: var(--ff-danger-soft); color: var(--ff-status-failed); font-size: 13px; font-weight: 600; }
    .all-good { display: flex; align-items: center; gap: var(--ff-space-3); padding: var(--ff-space-4); border-radius: 14px;
      background: linear-gradient(135deg, var(--ff-success-soft), #f0fdf4); color: var(--ff-success); font-weight: 600;
      box-shadow: inset 0 0 0 1px rgba(22, 163, 74, .18); }
    .refresh { display: flex; align-items: center; justify-content: flex-end; gap: 8px; font-size: 13px; margin-top: var(--ff-space-4); }
    .refresh::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--ff-status-completed);
      animation: pulse 2s ease-in-out infinite; }
    @keyframes pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(22, 163, 74, .45); } 50% { box-shadow: 0 0 0 6px rgba(22, 163, 74, 0); } }
  `,
})
export class DashboardPage implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private timer?: ReturnType<typeof setInterval>;

  protected readonly hhmm = hhmm;
  protected readonly today = new Date();
  protected readonly state = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<DashboardSummary | null>(null);
  protected readonly updatedAt = signal<Date | null>(null);

  protected readonly firstName = computed(() => this.auth.user()?.fullName.split(' ')[0] ?? '');
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  ngOnInit(): void {
    this.load();
    this.timer = setInterval(() => this.load(true), REFRESH_MS);
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  load(quiet = false): void {
    if (!quiet || !this.data()) this.state.set('loading');
    this.http.get<DashboardSummary>('/api/dashboard/summary').subscribe({
      next: (d) => { this.data.set(d); this.updatedAt.set(new Date()); this.state.set('ready'); },
      error: (e) => {
        // a failed background refresh keeps showing the last figures instead of blanking the page
        if (quiet && this.data()) return;
        this.error.set(problemMessage(e));
        this.state.set('error');
      },
    });
  }

  protected pct(part: number, total: number): number {
    return total === 0 ? 0 : (part / total) * 100;
  }

  protected initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
  }
}
