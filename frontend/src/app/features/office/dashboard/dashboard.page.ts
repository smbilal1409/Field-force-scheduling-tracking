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
        <section class="dashboard-hero" aria-label="Crew operations overview">
          <img src="/worksync-dashboard.jpg" alt="Field service professional reviewing a work schedule on site" />
          <div class="dashboard-hero__shade"></div>
          <div class="dashboard-hero__copy">
            <span class="dashboard-hero__eyebrow">CREWPILOT · OPERATIONS</span>
            <h3>Keep every crew<br />moving forward.</h3>
            <p>One clear view of today's work, people and priorities.</p>
          </div>
        </section>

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
    .welcome { display:flex; justify-content:space-between; align-items:flex-end; gap:20px; flex-wrap:wrap; margin-bottom:28px; }
    .welcome h2 { font-size:clamp(25px,2.5vw,32px); font-weight:760; letter-spacing:-.045em; color:#263b44; }
    .welcome p { margin:7px 0 0; font-size:14px; }
    .dashboard-hero { position:relative; min-height:190px; margin:0 0 22px; overflow:hidden; border-radius:20px; isolation:isolate; background:#284b4d; box-shadow:0 12px 28px rgba(32,54,55,.12); }
    .dashboard-hero img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:center 43%; z-index:-2; }
    .dashboard-hero__shade { position:absolute; inset:0; z-index:-1; background:linear-gradient(90deg,rgba(25,55,55,.91) 0%,rgba(25,55,55,.73) 38%,rgba(25,55,55,.08) 100%); }
    .dashboard-hero__copy { padding:27px 30px; color:#fff; max-width:470px; }
    .dashboard-hero__eyebrow { display:inline-block; margin-bottom:10px; color:#d5e7dc; font-size:10px; font-weight:800; letter-spacing:.16em; }
    .dashboard-hero h3 { margin:0; color:#fff; font-size:clamp(22px,2.2vw,29px); line-height:1.08; font-weight:760; letter-spacing:-.04em; }
    .dashboard-hero p { margin:9px 0 0; color:rgba(255,255,255,.88); font-size:13px; }
    .actions { display:flex; gap:10px; }
    .actions a { min-height:44px; border-radius:12px; font-weight:650; }
    .kpis { display:grid; gap:17px; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); margin-bottom:22px; }
    .kpi { display:grid; gap:6px; min-height:190px; padding:21px; text-decoration:none; color:inherit; border-radius:18px; border-top:3px solid #dce8e3; transition:transform .18s ease,box-shadow .18s ease; }
    .kpi:hover { box-shadow:0 14px 30px rgba(32,44,50,.10); transform:translateY(-3px); }
    .kpi--alert { border-color:#e8c7c2; border-top-color:#c97870; background:linear-gradient(145deg,#fffefa,#fff7f5); }
    .kpi--warn { border-color:#ead9bb; border-top-color:#c49a57; background:linear-gradient(145deg,#fffefa,#fffbf2); }
    .kpi__icon { display:grid; place-items:center; width:43px; height:43px; border-radius:14px; margin-bottom:8px; }
    .kpi__icon[data-c=completed] { background:#e8f3ed; color:#38836c; }
    .kpi__icon[data-c=started] { background:#f8efe1; color:#a87532; }
    .kpi__icon[data-c=overdue] { background:#faecea; color:#bd5c55; }
    .kpi__icon[data-c=unassigned] { background:#edf0ef; color:#68757a; }
    .kpi__value { font-size:38px; font-weight:760; line-height:1.05; letter-spacing:-.04em; font-variant-numeric:tabular-nums; color:#263b44; }
    .kpi__value small { font-size:18px; color:var(--ff-text-muted); font-weight:650; }
    .kpi__label { font-weight:700; font-size:15px; }
    .kpi__hint { font-size:13px; }
    .kpi mat-progress-bar { margin-top:10px; border-radius:6px; }
    .grid { display:grid; grid-template-columns:minmax(0,1.2fr) minmax(320px,.9fr); gap:18px; }
    @media (max-width:1050px) { .grid { grid-template-columns:1fr; } }
    .panel { padding:23px; border-radius:18px; }
    .panel header { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:19px; }
    .panel h3 { font-size:17px; font-weight:750; letter-spacing:-.02em; color:#2a3d45; }
    .staff,.overdue { list-style:none; margin:0; padding:0; display:grid; gap:16px; }
    .staff li { display:flex; gap:13px; align-items:center; }
    .avatar { position:relative; display:grid; place-items:center; flex:0 0 40px; height:40px; border-radius:14px; background:#e9efed; color:#315d59; font-weight:750; font-size:13px; }
    .duty { position:absolute; right:-2px; bottom:-2px; width:12px; height:12px; border-radius:50%; border:2px solid #fffefa; background:#c3c8d2; }
    .duty--on { background:#38836c; }
    .staff__main { flex:1; min-width:0; }
    .staff__top { display:flex; justify-content:space-between; gap:8px; align-items:center; }
    .small { font-size:13px; }
    .bar { display:flex; height:9px; margin-top:8px; border-radius:8px; overflow:hidden; background:#edf0ed; }
    .seg { height:100%; }
    .seg--done { background:#38836c; } .seg--fail { background:#bd5c55; } .seg--now { background:#c18a3d; }
    .legend { display:flex; flex-wrap:wrap; align-items:center; gap:5px 13px; font-size:12px; margin:20px 0 0; }
    .legend i { display:inline-block; width:9px; height:9px; border-radius:3px; margin-right:-7px; }
    .legend .rest { background:#edf0ed; }
    .overdue li { display:flex; justify-content:space-between; align-items:center; gap:12px; padding-bottom:14px; border-bottom:1px solid var(--ff-border); }
    .overdue li:last-child { border-bottom:0; padding-bottom:0; }
    .overdue li div { display:flex; flex-direction:column; min-width:0; gap:3px; }
    .late { flex:0 0 auto; padding:5px 10px; border-radius:999px; background:#faecea; color:#a94f49; font-size:12px; font-weight:700; }
    .all-good { display:flex; align-items:center; gap:10px; padding:16px; border-radius:13px; background:#e8f3ed; color:#34745f; font-weight:600; }
    .refresh { font-size:12px; text-align:right; margin-top:18px; }
    @media(max-width:600px) { .welcome { align-items:flex-start; } .dashboard-hero { min-height:175px; } .dashboard-hero__copy { padding:22px 20px; } .dashboard-hero__shade { background:linear-gradient(90deg,rgba(25,55,55,.91),rgba(25,55,55,.58)); } .actions { width:100%; } .actions a { flex:1; } .panel { padding:17px; } .kpis { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; } .kpi { min-height:160px; padding:15px; } .kpi__value { font-size:31px; } .overdue li { align-items:flex-start; } .late { white-space:nowrap; } }
  `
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
