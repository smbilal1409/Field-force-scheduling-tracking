import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { problemMessage } from '../../../core/api/problem';
import { AuthService } from '../../../core/auth/auth.service';
import { LocationTracker } from '../../../core/tracking/location-tracker.service';
import { Job } from '../../../core/models/job';
import { Outbox } from '../../../core/offline/outbox.service';
import { applyPending } from '../../../core/offline/pending-overlay';
import { hhmm } from '../../../core/util/dates';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { PriorityBadge, StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { FieldJobsApi } from '../field-jobs.api';

/**
 * Field home: today's jobs in the order to do them (the server sorts by time window, then priority).
 * Built for a phone held in one hand: the next job is a big card with Navigate / Open job, the rest is a
 * compact timeline, finished jobs fold away, and a progress ring sits next to the greeting. When off duty
 * the duty switch from the top bar is repeated as a large button.
 */
@Component({
  selector: 'app-today-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, StateView, StatusChip, PriorityBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hello">
      <div>
        <h2>{{ greeting() }}, {{ firstName() }}</h2>
        @if (state() === 'ready' && jobs().length) {
          <p class="ff-muted">{{ remaining() ? remaining() + (remaining() === 1 ? ' job' : ' jobs') + ' to go' : 'All finished 🎉' }}</p>
        }
      </div>
      <div class="hello__right">
        @if (state() === 'ready' && jobs().length) {
          <span class="ring" role="img" [attr.aria-label]="done() + ' of ' + jobs().length + ' jobs done'">
            <svg viewBox="0 0 52 52" aria-hidden="true">
              <circle class="ring__track" cx="26" cy="26" r="22" />
              <circle class="ring__fill" cx="26" cy="26" r="22" [attr.stroke-dashoffset]="ringOffset()" />
            </svg>
            <b>{{ done() }}/{{ jobs().length }}</b>
          </span>
        }
        <button mat-icon-button (click)="load()" [disabled]="state() === 'loading'" aria-label="Refresh"><mat-icon>refresh</mat-icon></button>
      </div>
    </section>

    @if (tracker.duty() && !tracker.isOnDuty()) {
      <section class="off" aria-labelledby="off-title">
        <span class="off__icon"><mat-icon>location_off</mat-icon></span>
        <h3 id="off-title">You're off duty</h3>
        <p>Go on duty to start your day. Your location is shared with the office only while you're on duty.</p>
        <button mat-flat-button type="button" (click)="tracker.setOnDuty(true)" [disabled]="tracker.busy()">
          <mat-icon>play_arrow</mat-icon> Go on duty
        </button>
      </section>
    }

    <app-state-view [state]="state()" [empty]="jobs().length === 0" [error]="error()" (retry)="load()"
                    loadingText="Loading your jobs…" errorTitle="Could not load your jobs"
                    emptyIcon="beach_access" emptyTitle="No jobs today" emptyText="Nothing is scheduled for you today. Check again later or ask your planner.">
      @if (next(); as n) {
        <article class="hero" [attr.aria-label]="(n.status === 'Started' ? 'In progress: ' : 'Up next: ') + n.title">
          <span class="hero__kicker"><mat-icon>near_me</mat-icon>{{ n.status === 'Started' ? 'In progress' : 'Up next' }}</span>
          <div class="hero__time">{{ hhmm(n.windowStart) }} – {{ hhmm(n.windowEnd) }}</div>
          <h3>{{ n.title }}</h3>
          <p><strong>{{ n.site.customerName }}</strong> · {{ n.site.name }}<br>{{ n.site.address }}</p>
          @if (n.isOverdue || n.priority === 'High' || n.priority === 'Urgent') {
            <div class="hero__chips">
              @if (n.isOverdue) { <app-status-chip [status]="n.status" [overdue]="true" /> }
              @if (n.priority === 'High' || n.priority === 'Urgent') { <app-priority-badge [priority]="n.priority" /> }
            </div>
          }
          <div class="hero__actions">
            <a mat-stroked-button class="hero__nav" [href]="mapsUrl(n)" target="_blank" rel="noopener"><mat-icon>directions</mat-icon> Navigate</a>
            <a mat-flat-button class="hero__open" [routerLink]="['/field/jobs', n.id]">Open job <mat-icon iconPositionEnd>chevron_right</mat-icon></a>
          </div>
        </article>
      }

      @if (later().length) {
        <h3 class="sec">{{ next() ? 'Later today' : 'Your jobs today' }}</h3>
        <ol class="tl">
          @for (j of later(); track j.id) {
            <li>
              <span class="tl__time">{{ hhmm(j.windowStart) }}</span>
              <a class="tl__card" [routerLink]="['/field/jobs', j.id]"
                 [attr.aria-label]="j.title + ' at ' + j.site.name + ', ' + hhmm(j.windowStart) + ' to ' + hhmm(j.windowEnd)">
                <div class="tl__top">
                  <strong>{{ j.title }}</strong>
                  <app-status-chip [status]="j.status" [overdue]="j.isOverdue" />
                </div>
                <span class="tl__site">{{ j.site.customerName }} · {{ j.site.name }}</span>
                @if (j.priority === 'High' || j.priority === 'Urgent') { <app-priority-badge [priority]="j.priority" /> }
              </a>
            </li>
          }
        </ol>
      }

      @if (finishedJobs().length) {
        <button type="button" class="fin" (click)="showFinished.set(!showFinished())" [attr.aria-expanded]="showFinished()">
          <span><mat-icon>check_circle</mat-icon> Finished ({{ finishedJobs().length }})</span>
          <mat-icon>{{ showFinished() ? 'expand_less' : 'expand_more' }}</mat-icon>
        </button>
        @if (showFinished()) {
          <ol class="tl tl--done">
            @for (j of finishedJobs(); track j.id) {
              <li>
                <span class="tl__time">{{ hhmm(j.windowStart) }}</span>
                <a class="tl__card" [routerLink]="['/field/jobs', j.id]">
                  <div class="tl__top"><strong>{{ j.title }}</strong><app-status-chip [status]="j.status" /></div>
                  <span class="tl__site">{{ j.site.customerName }} · {{ j.site.name }}</span>
                </a>
              </li>
            }
          </ol>
        }
      }
    </app-state-view>
  `,
  styles: `
    .hello { display: flex; align-items: center; justify-content: space-between; gap: var(--ff-space-2); margin-bottom: var(--ff-space-4);
      padding: var(--ff-space-4); border: 1px solid var(--ff-border); border-radius: var(--ff-radius-card);
      background: var(--ff-primary-tint);
    }
    .hello h2 { font-size: clamp(22px, 4vw, 28px); font-weight: 800; letter-spacing: -0.01em; }
    .hello p { margin: 2px 0 0; }
    .hello__right { display: flex; align-items: center; gap: 2px; }
    .ring { position: relative; width: 52px; height: 52px; flex: 0 0 52px; }
    .ring svg { width: 52px; height: 52px; transform: rotate(-90deg); }
    .ring circle { fill: none; stroke-width: 6; }
    .ring__track { stroke: var(--ff-bg-2); }
    .ring__fill { stroke: var(--ff-primary); stroke-linecap: round; stroke-dasharray: 138.23; transition: stroke-dashoffset .4s; }
    .ring b { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums; }

    .off { margin-bottom: var(--ff-space-4); padding: var(--ff-space-4); border-radius: 18px; background: var(--ff-surface); border: 1px solid var(--ff-border); box-shadow: var(--ff-shadow-card); }
    .off__icon { display: grid; place-items: center; width: 44px; height: 44px; margin-bottom: 10px; border-radius: 12px; background: var(--ff-bg-2); color: var(--ff-text-muted); }
    .off h3 { font-size: 17px; font-weight: 600; }
    .off p { margin: 4px 0 12px; color: var(--ff-text-muted); font-size: 14px; }
    .off button { width: 100%; height: 50px; font-size: 15px; }

    .hero { margin-bottom: var(--ff-space-5); padding: var(--ff-space-4); border-radius: 18px; background: var(--ff-primary-deep); color: #fff; }
    .hero__kicker { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ff-accent-soft); }
    .hero__kicker mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .hero__time { margin: 6px 0 2px; font-size: 26px; font-weight: 600; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
    .hero h3 { font-size: 18px; font-weight: 700; color: inherit; }
    .hero p { margin: 4px 0 0; color: var(--ff-primary-soft); font-size: 14px; line-height: 1.4; }
    .hero p strong { color: #fff; font-weight: 600; }
    .hero__chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .hero__actions { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ff-space-2); margin-top: var(--ff-space-4); }
    .hero__actions a { height: 48px; font-size: 15px; }
    .hero__nav:not(:disabled) { --mat-button-outlined-label-text-color: #fff; --mat-button-outlined-outline-color: rgba(255, 255, 255, .28); background: rgba(255, 255, 255, .08); }
    .hero__nav:not(:disabled):hover { background: rgba(255, 255, 255, .16); }
    .hero__open { --mat-button-filled-container-color: #fff; --mat-button-filled-label-text-color: var(--ff-text); }

    .sec { margin: 0 0 var(--ff-space-2); font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ff-text-muted); }
    .tl { list-style: none; margin: 0 0 var(--ff-space-3); padding: 0; display: grid; gap: var(--ff-space-2); }
    .tl li { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 10px; }
    .tl__time { padding-top: 14px; text-align: right; font-size: 13.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .tl__card { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 12px 14px; border-radius: 14px;
                background: var(--ff-surface); border: 1px solid var(--ff-border); color: inherit; text-decoration: none; -webkit-tap-highlight-color: transparent; }
    .tl__card::before { content: ''; position: absolute; left: -10px; top: 20px; width: 6px; height: 6px; border-radius: 50%; background: var(--ff-accent); }
    .tl__card:hover, .tl__card:active { background: var(--ff-surface-hover); border-color: var(--ff-border-strong); }
    .tl__top { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--ff-space-2); width: 100%; }
    .tl__top strong { min-width: 0; overflow-wrap: anywhere; font-size: 15.5px; font-weight: 600; }
    .tl__site { font-size: 13.5px; color: var(--ff-text-muted); }
    .tl--done .tl__card { opacity: .7; }
    .fin { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 48px; margin-bottom: var(--ff-space-2); padding: 0 14px;
           border: 0; border-radius: 12px; background: var(--ff-bg-2); color: var(--ff-status-completed-ink); font: 600 14px var(--ff-font); cursor: pointer; }
    .fin span { display: inline-flex; align-items: center; gap: 6px; }
    .fin mat-icon { font-size: 20px; width: 20px; height: 20px; }
  `,
})
export class TodayPage implements OnInit {
  private readonly api = inject(FieldJobsApi);
  private readonly auth = inject(AuthService);
  private readonly outbox = inject(Outbox);
  protected readonly tracker = inject(LocationTracker);

  protected readonly hhmm = hhmm;
  protected readonly state = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly jobs = signal<Job[]>([]);

  protected readonly firstName = computed(() => this.auth.user()?.fullName.split(' ')[0] ?? '');
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });
  protected readonly done = computed(() => this.jobs().filter((j) => this.finished(j)).length);
  protected readonly remaining = computed(() => this.jobs().length - this.done());
  /** The job in progress, otherwise the first one not finished yet. */
  protected readonly nextId = computed(() =>
    (this.jobs().find((j) => j.status === 'Started') ?? this.jobs().find((j) => !this.finished(j)))?.id ?? null);

  protected readonly next = computed(() => this.jobs().find((j) => j.id === this.nextId()) ?? null);
  protected readonly later = computed(() => this.jobs().filter((j) => j.id !== this.nextId() && !this.finished(j)));
  protected readonly finishedJobs = computed(() => this.jobs().filter((j) => this.finished(j)));
  protected readonly showFinished = signal(false);
  /** SVG ring: circumference 2πr (r = 22) minus the done share. */
  protected readonly ringOffset = computed(() => {
    const total = this.jobs().length;
    return 138.23 * (1 - (total ? this.done() / total : 0));
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.state.set('loading');
    this.api.myJobs().subscribe({
      next: (jobs) => { this.jobs.set(jobs.map((j) => applyPending(j, this.outbox.items()))); this.state.set('ready'); },
      error: (e) => { this.error.set(problemMessage(e)); this.state.set('error'); },
    });
  }

  protected mapsUrl(j: Job): string {
    return `https://www.google.com/maps/dir/?api=1&destination=${j.site.latitude},${j.site.longitude}`;
  }

  protected finished(j: Job): boolean {
    return j.status === 'Completed' || j.status === 'Failed';
  }
}
