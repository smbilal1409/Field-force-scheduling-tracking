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
      <div>
        <h2>{{ greeting() }}, {{ firstName() }}</h2>
        <p class="ff-muted">{{ today | date: 'EEEE d MMMM y' }}
          @if (data()) { · {{ data()!.totalToday }} jobs today · {{ data()!.onDuty }} on duty now }</p>
      </div>
      <div class="actions">
        <a mat-stroked-button routerLink="/office/schedule"><mat-icon>calendar_month</mat-icon> Schedule</a>
        <a mat-flat-button routerLink="/office/live-map"><mat-icon>map</mat-icon> Live map</a>
      </div>
    </section>

    <app-state-view [state]="state()" [error]="error()" (retry)="load()" loadingText="Loading today's figures…">
      @if (data(); as d) {
        <section class="kpis" aria-label="Today at a glance">
          <a class="ff-card kpi kpi--hero" routerLink="/office/jobs" [queryParams]="{ status: 'Completed', date: d.date }">
            <span class="kpi__head"><span class="kpi__label">Completed today</span><span class="kpi__icon"><mat-icon>check_circle</mat-icon></span></span>
            <span class="kpi__value">{{ d.completedToday }}<small> / {{ d.totalToday }}</small></span>
            <span class="kpi__hint">{{ d.failedToday === 0 ? 'No failed jobs today' : d.failedToday + ' failed today' }}</span>
            <mat-progress-bar mode="determinate" [value]="pct(d.completedToday, d.totalToday)" aria-hidden="true" />
          </a>
          <a class="ff-card kpi" routerLink="/office/jobs" [queryParams]="{ status: 'Started' }">
            <span class="kpi__head"><span class="kpi__label">In progress</span><span class="kpi__icon" data-c="started"><mat-icon>play_circle</mat-icon></span></span>
            <span class="kpi__value">{{ d.inProgress }}</span>
            <span class="kpi__hint">Being worked on right now</span>
          </a>
          <a class="ff-card kpi" [class.kpi--alert]="d.overdue > 0" routerLink="/office/jobs" [queryParams]="{ overdue: true }">
            <span class="kpi__head"><span class="kpi__label">Overdue</span><span class="kpi__icon" data-c="overdue"><mat-icon>schedule</mat-icon></span></span>
            <span class="kpi__value">{{ d.overdue }}</span>
            <span class="kpi__hint">Time window passed, not finished</span>
          </a>
          <a class="ff-card kpi" [class.kpi--warn]="d.unassigned > 0" routerLink="/office/jobs" [queryParams]="{ unassigned: true }">
            <span class="kpi__head"><span class="kpi__label">Not assigned yet</span><span class="kpi__icon" data-c="unassigned"><mat-icon>inbox</mat-icon></span></span>
            <span class="kpi__value">{{ d.unassigned }}</span>
            <span class="kpi__hint">Today and upcoming</span>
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
    .welcome { display: flex; justify-content: space-between; align-items: flex-end; gap: var(--ff-space-4); flex-wrap: wrap; margin-bottom: var(--ff-space-5); }
    .welcome h2 { font-size: 24px; font-weight: 600; letter-spacing: -0.01em; }
    .welcome p { margin: var(--ff-space-1) 0 0; font-size: 15px; }
    .actions { display: flex; gap: var(--ff-space-2); flex-wrap: wrap; }
    .kpis { display: grid; gap: var(--ff-space-4); grid-template-columns: minmax(0, 1.25fr) repeat(3, minmax(0, 1fr)); margin-bottom: var(--ff-space-5); }
    @media (max-width: 1199.98px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 559.98px) { .kpis { grid-template-columns: 1fr; } }
    .kpi { display: flex; flex-direction: column; gap: var(--ff-space-1); text-decoration: none; color: inherit; transition: border-color .15s, box-shadow .15s; }
    .kpi:hover { border-color: var(--ff-border-strong); box-shadow: 0 4px 16px rgba(56, 49, 58, .06); }
    .kpi__head { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--ff-space-3); }
    .kpi__label { font-size: 14px; font-weight: 500; color: var(--ff-text-muted); }
    .kpi__icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; background: var(--ff-bg-2); color: var(--ff-text-muted); }
    .kpi__icon mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .kpi__icon[data-c=started] { color: var(--ff-status-started-ink); }
    .kpi__icon[data-c=overdue] { color: var(--ff-status-failed-ink); }
    .kpi__icon[data-c=unassigned] { color: var(--ff-status-created-ink); }
    .kpi__value { font-size: 34px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.1; font-variant-numeric: tabular-nums; }
    .kpi__value small { font-size: 18px; color: var(--ff-text-muted); font-weight: 500; }
    .kpi__hint { font-size: 13px; color: var(--ff-text-muted); }
    .kpi--alert { border-color: var(--ff-status-failed-line); }
    .kpi--alert .kpi__value { color: var(--ff-status-failed-ink); }
    .kpi--warn { border-color: color-mix(in srgb, var(--ff-status-started) 45%, white); }
    .kpi--warn .kpi__value { color: var(--ff-status-started-ink); }
    .kpi--hero { background: var(--ff-text); border-color: var(--ff-text); color: #fff; }
    .kpi--hero:hover { border-color: var(--ff-text); }
    .kpi--hero .kpi__label, .kpi--hero .kpi__hint, .kpi--hero .kpi__value small { color: #c9c1cb; }
    .kpi--hero .kpi__icon { background: rgba(255, 255, 255, .08); color: var(--ff-accent); }
    .kpi mat-progress-bar { margin-top: var(--ff-space-3); border-radius: 999px;
      --mat-progress-bar-active-indicator-color: var(--ff-accent); --mat-progress-bar-track-color: rgba(255, 255, 255, .12); }
    .grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: var(--ff-space-4); }
    @media (max-width: 1023.98px) { .grid { grid-template-columns: 1fr; } }
    .panel header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--ff-space-4); }
    .panel h3 { font-size: 16px; font-weight: 600; }
    .staff, .overdue { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .staff li { display: flex; gap: var(--ff-space-3); align-items: center; }
    .avatar { position: relative; display: grid; place-items: center; flex: 0 0 38px; height: 38px; border-radius: 50%; background: var(--ff-primary-soft); color: var(--ff-primary-ink); font-weight: 600; font-size: 13px; }
    .duty { position: absolute; right: -1px; bottom: -1px; width: 12px; height: 12px; border-radius: 50%; border: 2px solid #fff; background: var(--ff-border-strong); }
    .duty--on { background: var(--ff-status-completed); }
    .staff__main { flex: 1; min-width: 0; }
    .staff__top { display: flex; justify-content: space-between; gap: var(--ff-space-2); font-size: 14px; }
    .staff__top strong { font-weight: 600; }
    .small { font-size: 13px; }
    .bar { display: flex; gap: 2px; height: 8px; margin-top: 6px; border-radius: 999px; overflow: hidden; background: var(--ff-bg-2); }
    .seg { height: 100%; }
    .seg--done { background: var(--ff-status-completed); }
    .seg--fail { background: var(--ff-status-failed); }
    .seg--now { background: var(--ff-status-started); }
    .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; font-size: 12px; margin: var(--ff-space-4) 0 0; }
    .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: -8px; }
    .legend .rest { background: var(--ff-bg-2); box-shadow: inset 0 0 0 1px var(--ff-border); }
    .overdue li { display: flex; justify-content: space-between; align-items: center; gap: var(--ff-space-3); padding-bottom: 14px; border-bottom: 1px solid var(--ff-border); }
    .overdue li:last-child { border-bottom: 0; padding-bottom: 0; }
    .overdue li div { display: flex; flex-direction: column; min-width: 0; font-size: 14px; }
    .overdue strong { font-weight: 600; }
    .late { flex: 0 0 auto; padding: 2px 10px; border-radius: 999px; box-shadow: inset 0 0 0 1px var(--ff-status-failed-line); color: var(--ff-status-failed-ink); font-size: 12px; font-weight: 600; white-space: nowrap; }
    .all-good { display: flex; align-items: center; gap: var(--ff-space-2); padding: var(--ff-space-4); border-radius: var(--ff-radius-control); background: var(--ff-success-soft); color: var(--ff-success); font-weight: 500; font-size: 14px; }
    .refresh { font-size: 13px; text-align: right; margin-top: var(--ff-space-4); }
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
