import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { problemMessage } from '../../../core/api/problem';
import { AuthService } from '../../../core/auth/auth.service';
import { DashboardSummary } from '../../../core/models/dashboard';
import { NotificationService } from '../../../core/ui/notification.service';
import { hhmm } from '../../../core/util/dates';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { JobCommands } from '../jobs/job-commands.service';
import { openJobDetail } from '../jobs/job-detail.dialog';
import { JobsApi } from '../jobs/jobs.api';
import { DashboardApi } from './dashboard.api';

const REFRESH_MS = 30_000;

type AttentionFilter = 'all' | 'overdue' | 'unassigned';

interface AttentionItem {
  id: number;
  kind: 'overdue' | 'unassigned';
  title: string;
  detail: string;
  when: string;
}

/**
 * Office home: "is the day going to plan?" at a glance. The numbers come from GET /api/dashboard/summary,
 * computed by SQL on the server (the brief forbids counting in Angular). Layout: header with actions,
 * one KPI strip, a "needs attention" list (overdue + unassigned) and field staff progress. Administrators
 * also get quick links to the record pages and the record counts. Refreshes every 30 s.
 */
@Component({
  selector: 'app-dashboard-page',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, MatTooltipModule, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="head ff-card">
      <div class="head__content">
        <div>
          <h2>{{ greeting() }}, {{ firstName() }}
            @if (isAdmin()) { <span class="role-badge">Administrator</span> }
          </h2>
          <p class="ff-muted">{{ today | date: 'EEEE d MMMM' }}
            @if (data()) { · {{ data()!.totalToday }} jobs today · {{ data()!.onDuty }} on duty now }</p>
        </div>
        <div class="actions">
          <button type="button" class="refresh" (click)="load()" [disabled]="state() === 'loading'"
                  matTooltip="Figures are calculated on the server and refresh every 30 seconds">
            <mat-icon>refresh</mat-icon>
            {{ updatedAt() ? 'Updated ' + (updatedAt() | date: 'HH:mm') : 'Refresh' }}
          </button>
          <a mat-stroked-button routerLink="/office/schedule"><mat-icon>calendar_month</mat-icon> Schedule</a>
          <a mat-stroked-button routerLink="/office/live-map"><mat-icon>map</mat-icon> Live map</a>
          <button mat-flat-button type="button" (click)="commands.create()"><mat-icon>add</mat-icon> New job</button>
        </div>
      </div>
      <picture class="head__photo" aria-hidden="true">
        <source media="(min-width: 1050px)" srcset="worksync-dashboard.jpg" />
        <img src="fieldforce-hero.svg" alt="" />
      </picture>
    </section>

    @if (isAdmin()) {
      <nav class="quick" aria-label="Records">
        <a class="ff-card quick__item" routerLink="/office/staff">
          <span class="quick__icon"><mat-icon>group_add</mat-icon></span>
          <span><strong>Staff</strong><small>Add or edit people</small></span>
        </a>
        <a class="ff-card quick__item" routerLink="/office/customers">
          <span class="quick__icon"><mat-icon>business</mat-icon></span>
          <span><strong>Customers</strong><small>Company records</small></span>
        </a>
        <a class="ff-card quick__item" routerLink="/office/sites">
          <span class="quick__icon"><mat-icon>add_location_alt</mat-icon></span>
          <span><strong>Sites</strong><small>Addresses &amp; map pins</small></span>
        </a>
        <a class="ff-card quick__item" routerLink="/status">
          <span class="quick__icon"><mat-icon>monitor_heart</mat-icon></span>
          <span><strong>System status</strong><small>API and database</small></span>
        </a>
      </nav>
    }

    <app-state-view [state]="state()" [error]="error()" (retry)="load()" loadingText="Loading today's figures…">
      @if (data(); as d) {
        <section class="ff-card strip" aria-label="Today at a glance">
          <a class="strip__cell strip__cell--hero" routerLink="/office/jobs" [queryParams]="{ status: 'Completed', date: d.date }">
            <span class="strip__label"><mat-icon>check_circle</mat-icon>Completed today</span>
            <span class="strip__value">{{ d.completedToday }}<small> / {{ d.totalToday }}</small></span>
            <mat-progress-bar mode="determinate" [value]="pct(d.completedToday, d.totalToday)"
                              [matTooltip]="d.failedToday === 0 ? 'No failed jobs today' : d.failedToday + ' failed today'" />
          </a>
          <a class="strip__cell" routerLink="/office/jobs" [queryParams]="{ status: 'Started' }">
            <span class="strip__label"><mat-icon data-c="started">play_circle</mat-icon>In progress</span>
            <span class="strip__value">{{ d.inProgress }}</span>
          </a>
          <a class="strip__cell" [class.strip__cell--alert]="d.overdue > 0" routerLink="/office/jobs" [queryParams]="{ overdue: true }">
            <span class="strip__label"><mat-icon data-c="overdue">schedule</mat-icon>Overdue</span>
            <span class="strip__value">{{ d.overdue }}</span>
          </a>
          <a class="strip__cell" [class.strip__cell--warn]="d.unassigned > 0" routerLink="/office/jobs" [queryParams]="{ unassigned: true }">
            <span class="strip__label"><mat-icon data-c="unassigned">inbox</mat-icon>Not assigned</span>
            <span class="strip__value">{{ d.unassigned }}</span>
          </a>
          <a class="strip__cell" routerLink="/office/live-map">
            <span class="strip__label"><mat-icon data-c="done">person_pin_circle</mat-icon>On duty</span>
            <span class="strip__value">{{ d.onDuty }}<small> / {{ d.staff.length }}</small></span>
          </a>
        </section>

        <div class="grid">
          <section class="ff-card panel" aria-labelledby="attention-title">
            <header>
              <h3 id="attention-title">Needs attention</h3>
              <div class="filters" role="group" aria-label="Show">
                <button type="button" class="fchip" [class.fchip--on]="filter() === 'all'" [attr.aria-pressed]="filter() === 'all'" (click)="filter.set('all')">
                  @if (filter() === 'all') { <mat-icon>check</mat-icon> } All {{ d.overdue + d.unassigned }}
                </button>
                <button type="button" class="fchip" [class.fchip--on]="filter() === 'overdue'" [attr.aria-pressed]="filter() === 'overdue'" (click)="filter.set('overdue')">
                  @if (filter() === 'overdue') { <mat-icon>check</mat-icon> } Overdue {{ d.overdue }}
                </button>
                <button type="button" class="fchip" [class.fchip--on]="filter() === 'unassigned'" [attr.aria-pressed]="filter() === 'unassigned'" (click)="filter.set('unassigned')">
                  @if (filter() === 'unassigned') { <mat-icon>check</mat-icon> } Unassigned {{ d.unassigned }}
                </button>
              </div>
            </header>
            @if (attention().length === 0) {
              <div class="all-good"><mat-icon>verified</mat-icon><span>Nothing needs your attention. The day is on track.</span></div>
            } @else {
              <ul class="att">
                @for (a of attention(); track a.kind + a.id) {
                  <li>
                    @if (a.kind === 'overdue') {
                      <span class="tag tag--overdue"><mat-icon>schedule</mat-icon>Overdue</span>
                    } @else {
                      <span class="tag tag--unassigned"><mat-icon>inbox</mat-icon>Unassigned</span>
                    }
                    <div class="att__main">
                      <strong>{{ a.title }}</strong>
                      <span class="ff-muted small">{{ a.detail }}</span>
                    </div>
                    <span class="att__when" [class.att__when--late]="a.kind === 'overdue'">{{ a.when }}</span>
                    @if (a.kind === 'unassigned') {
                      <button mat-flat-button type="button" class="att__btn" (click)="assign(a.id)" [disabled]="busyId() === a.id">Assign</button>
                    } @else {
                      <button mat-stroked-button type="button" class="att__btn" (click)="open(a.id)">Open</button>
                    }
                  </li>
                }
              </ul>
              <p class="more">
                @if (d.overdue > d.overdueJobs.length) { <a routerLink="/office/jobs" [queryParams]="{ overdue: true }">All overdue jobs</a> }
                @if (d.unassigned > d.unassignedJobs.length) { <a routerLink="/office/jobs" [queryParams]="{ unassigned: true }">All unassigned jobs</a> }
              </p>
            }
          </section>

          <div class="side">
            @if (isAdmin()) {
              <section class="ff-card panel" aria-labelledby="records-title">
                <header><h3 id="records-title">Records</h3></header>
                <div class="records">
                  <a routerLink="/office/staff"><strong>{{ d.records.fieldStaff }}</strong><span>Field staff</span></a>
                  <a routerLink="/office/customers"><strong>{{ d.records.customers }}</strong><span>Customers</span></a>
                  <a routerLink="/office/sites"><strong>{{ d.records.sites }}</strong><span>Sites</span></a>
                </div>
              </section>
            }

            <section class="ff-card panel" aria-labelledby="staff-title">
              <header><h3 id="staff-title">Field staff</h3><a mat-button routerLink="/office/schedule">Schedule</a></header>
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
                          <span class="ff-muted">{{ s.total === 0 ? 'No jobs' : (s.completed + s.failed) + ' of ' + s.total }}</span>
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
          </div>
        </div>
      }
    </app-state-view>
  `,
  styles: `
    .head {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      min-height: 128px;
      margin-bottom: var(--ff-space-5);
      overflow: hidden;
      color: #fff;
      background: var(--ff-primary-deep);
    }
    .head__content { z-index: 1; display: grid; align-content: center; gap: var(--ff-space-4); }
    .head__photo { display: none; }
    @media (min-width: 760px) {
      .head { grid-template-columns: minmax(0, 1fr) minmax(190px, 32%); min-height: 166px; }
      .head__photo { display: block; position: absolute; inset: 0 0 0 auto; width: 35%; }
      .head__photo::after {
        content: ''; position: absolute; inset: 0;
        background: linear-gradient(90deg, var(--ff-primary-deep), transparent 65%);
      }
      .head__photo img { width: 100%; height: 100%; object-fit: cover; object-position: center 45%; display: block; }
    }
    .head .ff-muted { color: var(--ff-primary-soft); }
    .actions button[mat-flat-button] {
      --mat-button-filled-container-color: #fff;
      --mat-button-filled-label-text-color: var(--ff-primary-deep);
    }
    .head h2 { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 24px; font-weight: 600; letter-spacing: -0.01em; }
    .head p { margin: var(--ff-space-1) 0 0; font-size: 15px; }
    .role-badge { padding: 3px 10px; border-radius: 999px; background: var(--ff-primary-soft); color: var(--ff-primary-ink); font-size: 12px; font-weight: 600; letter-spacing: 0; }
    .actions { display: flex; align-items: center; gap: var(--ff-space-2); flex-wrap: wrap; }
    .refresh { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border: 1px solid var(--ff-border); border-radius: 999px;
               background: var(--ff-surface); color: var(--ff-text-muted); font: 500 13px var(--ff-font); cursor: pointer; }
    .refresh:hover { border-color: var(--ff-border-strong); }
    .refresh mat-icon { font-size: 17px; width: 17px; height: 17px; color: var(--ff-primary); }

    .quick { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--ff-space-3); margin-bottom: var(--ff-space-5); }
    @media (max-width: 1023.98px) { .quick { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .quick__item { display: flex; align-items: center; gap: var(--ff-space-3); padding: 14px 16px; text-decoration: none; color: inherit; transition: border-color .15s; }
    .quick__item:hover { border-color: var(--ff-border-strong); }
    .quick__item strong { display: block; font-size: 14px; font-weight: 600; }
    .quick__item small { display: block; overflow-wrap: anywhere; font-size: 12px; color: var(--ff-text-muted); }
    .quick__icon { display: grid; place-items: center; flex: 0 0 36px; height: 36px; border-radius: 10px; background: var(--ff-primary-soft); color: var(--ff-primary); }
    .quick__icon mat-icon { font-size: 20px; width: 20px; height: 20px; }

    .strip { display: grid; grid-template-columns: minmax(0, 1.5fr) repeat(4, minmax(0, 1fr)); padding: 0; margin-bottom: var(--ff-space-5); overflow: hidden; }
    @media (max-width: 1099.98px) { .strip { grid-template-columns: repeat(2, minmax(0, 1fr)); } .strip__cell--hero { grid-column: 1 / -1; } }
    .strip__cell { display: flex; flex-direction: column; gap: 4px; padding: 16px 20px; border-left: 1px solid var(--ff-border); color: inherit; text-decoration: none; transition: background .15s; }
    @media (max-width: 1099.98px) { .strip__cell { border-left: 0; border-top: 1px solid var(--ff-border); } .strip__cell:nth-child(odd):not(.strip__cell--hero) { border-left: 1px solid var(--ff-border); } }
    .strip__cell:hover { background: var(--ff-surface-hover); }
    .strip__label { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 500; color: var(--ff-text-muted); }
    .strip__label mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--ff-text-muted); }
    .strip__label mat-icon[data-c=started] { color: var(--ff-status-started-ink); }
    .strip__label mat-icon[data-c=overdue] { color: var(--ff-status-failed-ink); }
    .strip__label mat-icon[data-c=unassigned] { color: var(--ff-status-created-ink); }
    .strip__label mat-icon[data-c=done] { color: var(--ff-status-completed-ink); }
    .strip__value { font-family: var(--ff-font-display); font-size: 28px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.15; font-variant-numeric: tabular-nums; }
    .strip__value small { font-size: 16px; font-weight: 500; color: var(--ff-text-muted); }
    .strip__cell--alert .strip__value { color: var(--ff-status-failed-ink); }
    .strip__cell--warn .strip__value { color: var(--ff-status-started-ink); }
    .strip__cell--hero { border-left: 0; background: var(--ff-text); color: #fff; }
    .strip__cell--hero:hover { background: var(--ff-text); }
    .strip__cell--hero .strip__label, .strip__cell--hero .strip__label mat-icon, .strip__cell--hero small { color: var(--ff-primary-soft); }
    .strip__cell--hero mat-progress-bar { margin-top: 6px; border-radius: 999px;
      --mat-progress-bar-active-indicator-color: var(--ff-status-completed-bg); --mat-progress-bar-track-color: rgba(255, 255, 255, .12); }

    .grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: var(--ff-space-4); align-items: start; }
    @media (max-width: 1023.98px) { .grid { grid-template-columns: 1fr; } }
    .side { display: grid; gap: var(--ff-space-4); }
    .panel header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--ff-space-2); margin-bottom: var(--ff-space-3); }
    .panel h3 { font-size: 16px; font-weight: 600; }
    .small { font-size: 13px; }

    .filters { display: flex; flex-wrap: wrap; gap: 6px; }
    .fchip { display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 12px; border: 1px solid var(--ff-border); border-radius: 999px;
             background: var(--ff-surface); color: var(--ff-text); font: 600 12.5px var(--ff-font); cursor: pointer; }
    .fchip mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .fchip--on { background: var(--ff-primary-soft); border-color: var(--ff-accent); color: var(--ff-primary-ink); }

    .att { list-style: none; margin: 0; padding: 0; }
    .att li { display: grid; grid-template-columns: 116px minmax(0, 1fr) auto auto; align-items: center; gap: var(--ff-space-3); padding: 11px 0; border-top: 1px solid var(--ff-border); font-size: 14px; }
    .att li:first-child { border-top: 0; }
    @media (max-width: 599.98px) { .att li { grid-template-columns: minmax(0, 1fr) auto; } .att li .tag { grid-column: 1 / -1; justify-self: start; } .att__when { display: none; } }
    .att__main { display: flex; flex-direction: column; min-width: 0; }
    .att__main strong { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .att__when { font-size: 13px; color: var(--ff-text-muted); white-space: nowrap; }
    .att__when--late { color: var(--ff-status-failed-ink); font-weight: 600; }
    .att__btn { min-width: 84px; }
    .tag { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 10px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; justify-self: start; }
    .tag mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .tag--overdue { color: var(--ff-status-failed-ink); box-shadow: inset 0 0 0 1px var(--ff-status-failed-line); }
    .tag--unassigned { color: var(--ff-status-created-ink); background: var(--ff-bg-2); }
    .more { display: flex; gap: var(--ff-space-4); margin: var(--ff-space-2) 0 0; font-size: 13px; }
    .more:empty { display: none; }
    .more a { color: var(--ff-primary-ink); font-weight: 600; }
    .all-good { display: flex; align-items: center; gap: var(--ff-space-2); padding: var(--ff-space-4); border-radius: var(--ff-radius-control); background: var(--ff-success-soft); color: var(--ff-success); font-weight: 500; font-size: 14px; }

    .records { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); text-align: center; }
    .records a { display: flex; flex-direction: column; padding: 4px; color: inherit; text-decoration: none; border-radius: var(--ff-radius-control); }
    .records a + a { border-left: 1px solid var(--ff-border); }
    .records a:hover strong { color: var(--ff-primary); }
    .records strong { font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .records span { font-size: 12.5px; color: var(--ff-text-muted); }

    .staff { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    .staff li { display: flex; gap: var(--ff-space-3); align-items: center; }
    .avatar { position: relative; display: grid; place-items: center; flex: 0 0 34px; height: 34px; border-radius: 50%; background: var(--ff-primary-soft); color: var(--ff-primary-ink); font-weight: 600; font-size: 12.5px; }
    .duty { position: absolute; right: -1px; bottom: -1px; width: 11px; height: 11px; border-radius: 50%; border: 2px solid #fff; background: var(--ff-border-strong); }
    .duty--on { background: var(--ff-status-completed); }
    .staff__main { flex: 1; min-width: 0; }
    .staff__top { display: flex; justify-content: space-between; gap: var(--ff-space-2); font-size: 13.5px; }
    .staff__top strong { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .staff__top span { white-space: nowrap; }
    .bar { display: flex; gap: 2px; height: 7px; margin-top: 5px; border-radius: 999px; overflow: hidden; background: var(--ff-bg-2); }
    .seg { height: 100%; }
    .seg--done { background: var(--ff-status-completed); }
    .seg--fail { background: var(--ff-status-failed); }
    .seg--now { background: var(--ff-status-started); }
    .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; font-size: 12px; margin: var(--ff-space-4) 0 0; }
    .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: -8px; }
    .legend .rest { background: var(--ff-bg-2); box-shadow: inset 0 0 0 1px var(--ff-border); }
  `,
})
export class DashboardPage implements OnInit, OnDestroy {
  private readonly api = inject(DashboardApi);
  private readonly jobsApi = inject(JobsApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly commands = inject(JobCommands);
  private timer?: ReturnType<typeof setInterval>;

  protected readonly today = new Date();
  protected readonly state = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<DashboardSummary | null>(null);
  protected readonly updatedAt = signal<Date | null>(null);
  protected readonly filter = signal<AttentionFilter>('all');
  protected readonly busyId = signal<number | null>(null);

  protected readonly isAdmin = computed(() => this.auth.hasRole(['Admin']));
  protected readonly firstName = computed(() => this.auth.user()?.fullName.split(' ')[0] ?? '');
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  /** Overdue jobs first (oldest first), then unassigned ones (soonest first) – both lists come sorted from SQL. */
  protected readonly attention = computed<AttentionItem[]>(() => {
    const d = this.data();
    if (!d) return [];
    const f = this.filter();
    const overdue: AttentionItem[] = f === 'unassigned' ? [] : d.overdueJobs.map((o) => ({
      id: o.id, kind: 'overdue', title: o.title,
      detail: `${o.siteName} · ${o.assignedUserName ?? 'Not assigned'}`,
      when: o.scheduledDate === d.date ? `due ${hhmm(o.windowEnd)}` : shortDate(o.scheduledDate),
    }));
    const unassigned: AttentionItem[] = f === 'overdue' ? [] : d.unassignedJobs.map((u) => ({
      id: u.id, kind: 'unassigned', title: u.title,
      detail: `${u.siteName} · not assigned`,
      when: u.scheduledDate === d.date ? `today ${hhmm(u.windowStart)}` : shortDate(u.scheduledDate),
    }));
    return [...overdue, ...unassigned];
  });

  ngOnInit(): void {
    this.load();
    this.timer = setInterval(() => this.load(true), REFRESH_MS);
    // a job created or assigned from this page (or anywhere else) refreshes the figures straight away
    this.commands.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(true));
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  load(quiet = false): void {
    if (!quiet || !this.data()) this.state.set('loading');
    this.api.summary().subscribe({
      next: (d) => { this.data.set(d); this.updatedAt.set(new Date()); this.state.set('ready'); },
      error: (e) => {
        // a failed background refresh keeps showing the last figures instead of blanking the page
        if (quiet && this.data()) return;
        this.error.set(problemMessage(e));
        this.state.set('error');
      },
    });
  }

  /** Loads the job (for its row version), then opens the usual staff picker. */
  protected assign(id: number): void {
    this.busyId.set(id);
    this.jobsApi.get(id).subscribe({
      next: (job) => { this.busyId.set(null); this.commands.chooseAndAssign(job); },
      error: (e) => { this.busyId.set(null); this.notify.error(problemMessage(e)); },
    });
  }

  protected open(id: number): void {
    openJobDetail(this.dialog, id);
  }

  protected pct(part: number, total: number): number {
    return total === 0 ? 0 : (part / total) * 100;
  }

  protected initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
  }
}

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
