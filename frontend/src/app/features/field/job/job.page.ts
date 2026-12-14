import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, numberAttribute, signal } from '@angular/core';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { Observable, filter, switchMap } from 'rxjs';
import { ProblemDetails, problemMessage } from '../../../core/api/problem';
import { Job } from '../../../core/models/job';
import { applyPending } from '../../../core/offline/pending-overlay';
import { Outbox, SendResult } from '../../../core/offline/outbox.service';
import { ConfirmService } from '../../../core/ui/confirm.service';
import { NotificationService } from '../../../core/ui/notification.service';
import { hhmm } from '../../../core/util/dates';
import { MapSite, SitesMap } from '../../../shared/map/sites-map';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { PriorityBadge, StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { FieldJobsApi } from '../field-jobs.api';
import { FailSheet } from './fail-sheet';

/**
 * One job on the phone: where, who to call, what to do, and ONE obvious next action in a sticky
 * bar at the bottom of the screen (thumb reach): Start → (report) → Complete, or Mark as failed.
 */
@Component({
  selector: 'app-field-job-page',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule, MatProgressSpinnerModule, StateView, StatusChip, PriorityBadge, SitesMap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="back" routerLink="/field/today"><mat-icon>arrow_back</mat-icon> Today's jobs</a>

    <app-state-view [state]="state()" [error]="error()" (retry)="load()" loadingText="Loading job…" errorTitle="Could not load this job">
      @if (job(); as j) {
        <header class="head">
          <div class="badges"><app-status-chip [status]="j.status" [overdue]="j.isOverdue" />
            @if (j.priority === 'High' || j.priority === 'Urgent') { <app-priority-badge [priority]="j.priority" /> }</div>
          <h2>{{ j.title }}</h2>
          <p class="when"><mat-icon>schedule</mat-icon>{{ hhmm(j.windowStart) }} – {{ hhmm(j.windowEnd) }}</p>
        </header>

        @if (waiting().length) {
          <div class="banner banner--sync" role="status"><mat-icon>cloud_upload</mat-icon>
            <span><strong>Saved on this phone</strong><br>{{ waiting().length === 1 ? 'This change' : waiting().length + ' changes' }} will be sent automatically when you are back online.</span></div>
        }
        @if (j.status === 'Completed') {
          <div class="banner banner--ok"><mat-icon>check_circle</mat-icon><span>Completed {{ j.completedAt | date: 'HH:mm' }}. Thank you!</span></div>
        }
        @if (j.status === 'Failed') {
          <div class="banner banner--fail"><mat-icon>cancel</mat-icon><span><strong>Marked as failed</strong><br>{{ j.failureReason }}</span></div>
        }
        @if (j.status === 'Started') {
          <div class="banner banner--info"><mat-icon>play_circle</mat-icon><span>Started at {{ j.startedAt | date: 'HH:mm' }}. Record the report when you are done.</span></div>
        }

        <section class="ff-card block">
          <h3>Site</h3>
          <p class="big"><strong>{{ j.site.customerName }}</strong> · {{ j.site.name }}</p>
          <p class="ff-muted">{{ j.site.address }}, {{ j.site.city }}</p>
          @if (j.site.accessNotes) { <p class="note"><mat-icon>info</mat-icon>{{ j.site.accessNotes }}</p> }
          <app-sites-map [sites]="mapSite()" height="170px" />
          <a mat-stroked-button class="wide" [href]="directionsUrl()" target="_blank" rel="noopener"><mat-icon>directions</mat-icon> Directions</a>
        </section>

        @if (j.site.contactName || j.site.contactPhone) {
          <section class="ff-card block">
            <h3>Contact</h3>
            <p class="big">{{ j.site.contactName || 'Site contact' }}</p>
            @if (j.site.contactPhone) {
              <a mat-stroked-button class="wide" [href]="'tel:' + j.site.contactPhone"><mat-icon>call</mat-icon> Call {{ j.site.contactPhone }}</a>
            }
          </section>
        }

        <section class="ff-card block">
          <h3>What to do</h3>
          <p class="desc">{{ j.description || 'No extra instructions.' }}</p>
        </section>

        <!-- sticky action bar: the one next step, in thumb reach -->
        @if (j.allowedActions.includes('Start') || j.allowedActions.includes('Complete')) {
          <div class="actionbar">
            @if (j.allowedActions.includes('Fail')) {
              <button mat-stroked-button class="fail" (click)="markFailed(j)" [disabled]="busy()">Can't do it</button>
            }
            @if (j.allowedActions.includes('Start')) {
              <button mat-flat-button class="primary" (click)="start(j)" [disabled]="busy()">
                @if (busy()) { <mat-spinner diameter="22" /> } @else { <span class="lbl"><mat-icon>play_arrow</mat-icon> Start job</span> }
              </button>
            } @else {
              <button mat-flat-button class="primary" (click)="finish(j)" [disabled]="busy()">
                @if (busy()) { <mat-spinner diameter="22" /> } @else if (j.hasReport) { <span class="lbl"><mat-icon>check</mat-icon> Complete job</span> } @else { <span class="lbl"><mat-icon>edit_note</mat-icon> Record report</span> }
              </button>
            }
          </div>
        }
      }
    </app-state-view>
  `,
  styles: `
    .back { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; color: var(--ff-primary); font-weight: 600; text-decoration: none; }
    .head { margin: var(--ff-space-1) 0 var(--ff-space-4); }
    .badges { display: flex; gap: var(--ff-space-2); align-items: center; flex-wrap: wrap; }
    .head h2 { font-size: 24px; font-weight: 600; letter-spacing: -0.01em; margin: var(--ff-space-2) 0 var(--ff-space-1); line-height: 1.25; }
    .when { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .banner { display: flex; gap: var(--ff-space-2); align-items: flex-start; padding: var(--ff-space-3) var(--ff-space-4); border-radius: var(--ff-radius-card); margin-bottom: var(--ff-space-3); }
    .banner--ok { background: var(--ff-success-soft); color: var(--ff-success); }
    .banner--fail { background: var(--ff-danger-soft); color: var(--ff-warn); }
    .banner--info { background: var(--ff-caution-soft); color: var(--ff-caution); }
    .banner--sync { background: var(--ff-status-assigned-bg); color: var(--ff-status-assigned-ink); }
    .block { margin-bottom: var(--ff-space-3); padding: var(--ff-space-4); display: grid; gap: var(--ff-space-2); }
    h3 { font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--ff-text-muted); margin: 0; }
    .big { font-size: 17px; margin: 0; }
    .block p { margin: 0; }
    .note { display: flex; gap: 6px; align-items: flex-start; padding: var(--ff-space-2) var(--ff-space-3); background: var(--ff-caution-soft); color: var(--ff-caution); border-radius: var(--ff-radius-control); font-size: 15px; }
    .note mat-icon { font-size: 18px; width: 18px; height: 18px; margin-top: 2px; }
    .desc { white-space: pre-line; font-size: 16px; line-height: 1.5; }
    .wide { width: 100%; height: 48px; font-size: 16px; }
    .actionbar {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
      display: grid; grid-template-columns: 1fr 1.6fr; gap: var(--ff-space-3);
      padding: var(--ff-space-3) var(--ff-space-4) calc(var(--ff-space-3) + env(safe-area-inset-bottom));
      background: color-mix(in srgb, var(--ff-surface) 88%, transparent); backdrop-filter: saturate(180%) blur(14px); -webkit-backdrop-filter: saturate(180%) blur(14px); border-top: 1px solid var(--ff-border); box-shadow: 0 -10px 30px -12px rgba(15, 23, 42, .18);
    }
    .actionbar:has(> :only-child) { grid-template-columns: 1fr; }
    .actionbar button { height: 54px; font-size: 17px; font-weight: 600; white-space: nowrap; padding-inline: 12px; border-radius: 14px; }
    .actionbar mat-spinner { margin: 0 auto; }
    .lbl { display: inline-flex; align-items: center; gap: 6px; }
    .fail { color: var(--ff-warn); border-color: color-mix(in srgb, var(--ff-warn) 40%, white); }
    @media (min-width: 680px) { .actionbar { left: 50%; transform: translateX(-50%); max-width: 640px; border-radius: 16px 16px 0 0; } }
  `,
})
export class FieldJobPage implements OnInit {
  readonly id = input.required({ transform: numberAttribute });

  private readonly api = inject(FieldJobsApi);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);
  private readonly sheet = inject(MatBottomSheet);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);

  protected readonly hhmm = hhmm;
  protected readonly state = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly job = signal<Job | null>(null);
  protected readonly busy = signal(false);
  /** Actions for this job still waiting in the offline outbox. */
  protected readonly waiting = computed(() => this.outbox.items().filter((i) => i.jobId === this.id() && i.status === 'pending'));

  protected readonly mapSite = computed<MapSite[]>(() => {
    const j = this.job();
    return j ? [{ id: j.site.id, lat: j.site.latitude, lng: j.site.longitude, title: j.site.name, subtitle: j.site.address }] : [];
  });

  /** Opens Google Maps (app on the phone, website elsewhere) with directions to the site. */
  protected readonly directionsUrl = computed(() => {
    const s = this.job()?.site;
    return s ? `https://www.google.com/maps/dir/?api=1&destination=${s.latitude},${s.longitude}` : '#';
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    if (!this.job()) this.state.set('loading');
    this.api.get(this.id()).subscribe({
      // apply actions still queued on the phone on top of what the server (or the offline cache) says
      next: (j) => { this.job.set(applyPending(j, this.outbox.items())); this.state.set('ready'); },
      error: (e) => {
        if (this.job()) return; // offline after a successful load: keep showing what we have
        const cached = e instanceof HttpErrorResponse && [0, 502, 503, 504].includes(e.status) ? this.api.cached(this.id()) : undefined;
        if (cached) { this.job.set(applyPending(cached, this.outbox.items())); this.state.set('ready'); return; }
        this.error.set(e instanceof HttpErrorResponse && e.status === 404 ? 'This job is not assigned to you (any more).'
          : e instanceof HttpErrorResponse && e.status === 0 ? 'You are offline and this job has not been opened on this phone before.'
          : problemMessage(e));
        this.state.set('error');
      },
    });
  }

  protected start(j: Job): void {
    this.confirm
      .ask({ title: 'Start this job?', message: `The office will see that you started “${j.title}” now.`, confirmText: 'Start job' })
      .pipe(filter(Boolean))
      .subscribe(() => this.run(this.api.start(j), 'Job started. Good luck!'));
  }

  /** Complete needs a report first (server rule) – go and record it; the report page completes the job. */
  protected finish(j: Job): void {
    if (!j.hasReport) {
      void this.router.navigate(['/field/jobs', j.id, 'report']);
      return;
    }
    this.confirm
      .ask({ title: 'Complete this job?', message: 'The job will be marked as done. This cannot be undone.', confirmText: 'Complete job' })
      .pipe(filter(Boolean))
      .subscribe(() => this.run(this.api.complete(j), 'Job completed. Well done!'));
  }

  protected markFailed(j: Job): void {
    this.sheet
      .open<FailSheet, unknown, string>(FailSheet)
      .afterDismissed()
      .pipe(filter((reason): reason is string => !!reason), switchMap((reason) => { this.busy.set(true); return this.api.fail(j, reason); }))
      .subscribe({ next: (r) => this.applied(r, 'Job marked as failed. The office has been told.'), error: (e) => this.failed(e) });
  }

  private run(call: Observable<SendResult<Job>>, message: string): void {
    this.busy.set(true);
    call.subscribe({ next: (r) => this.applied(r, message), error: (e) => this.failed(e) });
  }

  private applied(r: SendResult<Job>, message: string): void {
    this.busy.set(false);
    if (r.queued) {
      // no signal: the action is stored on the phone; show its effect now, the outbox sends it later
      this.job.update((j) => (j ? applyPending(j, this.outbox.items()) : j));
      this.notify.success('No connection – saved on this phone. It will be sent automatically.');
      return;
    }
    this.job.set(r.result!);
    this.notify.success(message);
  }

  /** e.g. the planner reassigned the job a moment ago (403/404) or it already changed status (409). */
  private failed(e: unknown): void {
    this.busy.set(false);
    const code = e instanceof HttpErrorResponse ? (e.error as ProblemDetails | null)?.code : undefined;
    this.notify.error(problemMessage(e));
    if (code === 'invalid_transition' || (e instanceof HttpErrorResponse && [403, 404].includes(e.status))) this.load();
  }
}
