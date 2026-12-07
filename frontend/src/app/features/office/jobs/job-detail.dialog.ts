import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, forkJoin, of } from 'rxjs';
import { problemMessage } from '../../../core/api/problem';
import { Job, JobHistoryEntry, JobReport, STATUS_LABELS } from '../../../core/models/job';
import { fromIsoDate, hhmm } from '../../../core/util/dates';
import { AuthImage } from '../../../shared/ui/auth-image/auth-image';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { PriorityBadge, StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { JobCommands } from './job-commands.service';
import { JobsApi } from './jobs.api';

/** Side panel with everything about one job: details, actions, and the status history timeline. */
@Component({
  selector: 'app-job-detail-dialog',
  imports: [DatePipe, AuthImage, MatDialogModule, MatButtonModule, MatIconModule, MatDividerModule, MatTooltipModule, StateView, StatusChip, PriorityBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel">
      <header class="top">
        <span class="ff-muted">Job #{{ id }}</span>
        <button mat-icon-button mat-dialog-close aria-label="Close"><mat-icon>close</mat-icon></button>
      </header>

      <app-state-view [state]="state()" [error]="error()" (retry)="load()" loadingText="Loading job…">
        @if (job(); as j) {
          <section class="head">
            <h2>{{ j.title }}</h2>
            <div class="badges"><app-status-chip [status]="j.status" [overdue]="j.isOverdue" /><app-priority-badge [priority]="j.priority" /></div>
          </section>

          <div class="actions">
            @if (j.allowedActions.includes('Assign')) {
              <button mat-flat-button (click)="commands.chooseAndAssign(j)"><mat-icon>person_add</mat-icon>{{ j.assignedUserId ? 'Reassign' : 'Assign' }}</button>
            }
            @if (editable()) { <button mat-stroked-button (click)="commands.edit(j)"><mat-icon>edit</mat-icon>Edit</button> }
            @if (j.allowedActions.includes('Unassign')) { <button mat-stroked-button (click)="commands.unassign(j)"><mat-icon>person_remove</mat-icon>Unassign</button> }
            @if (editable()) {
              <button mat-icon-button class="danger" (click)="remove(j)" matTooltip="Delete job" aria-label="Delete job"><mat-icon>delete</mat-icon></button>
            }
          </div>

          <dl class="facts">
            <dt><mat-icon>event</mat-icon></dt><dd>{{ date(j.scheduledDate) | date: 'EEEE d MMMM y' }}<br><span class="ff-muted">{{ hhmm(j.windowStart) }} – {{ hhmm(j.windowEnd) }}</span></dd>
            <dt><mat-icon>person</mat-icon></dt><dd>{{ j.assignedUserName ?? 'Not assigned yet' }}</dd>
            <dt><mat-icon>place</mat-icon></dt>
            <dd>
              <strong>{{ j.site.customerName }}</strong> · {{ j.site.name }}<br>
              <span class="ff-muted">{{ j.site.address }}, {{ j.site.city }}</span>
              @if (j.site.accessNotes) { <br><span class="note">{{ j.site.accessNotes }}</span> }
            </dd>
            @if (j.site.contactName || j.site.contactPhone) {
              <dt><mat-icon>call</mat-icon></dt>
              <dd>{{ j.site.contactName }} @if (j.site.contactPhone) { · <a [href]="'tel:' + j.site.contactPhone">{{ j.site.contactPhone }}</a> }</dd>
            }
          </dl>

          @if (j.description) { <h3>Instructions</h3><p class="desc">{{ j.description }}</p> }
          @if (j.failureReason) { <div class="failed"><mat-icon>report</mat-icon><div><strong>Could not be done</strong><br>{{ j.failureReason }}</div></div> }
          @if (report(); as r) {
            <h3>Report</h3>
            <div class="report">
              <p class="ff-muted small">Submitted by {{ r.submittedByName }} · {{ r.submittedAt | date: 'd MMM, HH:mm' }}</p>
              @if (r.notes) { <p class="desc">{{ r.notes }}</p> }
              <div class="photos">
                @for (p of r.photos; track p.id) {
                  <button class="photo" (click)="zoomed.set(zoomed() === p.id ? null : p.id)" [class.photo--zoomed]="zoomed() === p.id"
                          [attr.aria-label]="zoomed() === p.id ? 'Shrink photo' : 'Enlarge photo'">
                    <img [appAuthSrc]="p.url" alt="Photo from the job" />
                  </button>
                }
              </div>
              <div class="sig">
                <img [appAuthSrc]="r.signatureUrl" alt="Customer signature" />
                <span class="ff-muted small">Signed by {{ r.signedByName || 'customer' }}</span>
              </div>
            </div>
          } @else if (j.status === 'Completed' && !j.hasReport) { <p class="ff-muted">No report attached.</p> }

          <mat-divider />
          <h3>Status history</h3>
          <ol class="timeline">
            @for (h of history(); track h.id) {
              <li [attr.data-status]="h.newStatus">
                <span class="dot"></span>
                <div>
                  <strong>{{ h.oldStatus ? labels[h.oldStatus] + ' → ' : '' }}{{ labels[h.newStatus] }}</strong>
                  <span class="ff-muted"> by {{ h.changedByName }}</span>
                  <div class="ff-muted small">{{ h.changedAt | date: 'd MMM, HH:mm' }}</div>
                  @if (h.reason) { <div class="reason">“{{ h.reason }}”</div> }
                </div>
              </li>
            }
          </ol>
        }
      </app-state-view>
    </div>
  `,
  styles: `
    .panel { padding: var(--ff-space-4) var(--ff-space-5) var(--ff-space-6); }
    .top { display: flex; justify-content: space-between; align-items: center; }
    .head h2 { font-size: 22px; font-weight: 600; margin: var(--ff-space-1) 0 var(--ff-space-2); }
    .badges { display: flex; gap: var(--ff-space-2); align-items: center; flex-wrap: wrap; }
    .actions { display: flex; gap: var(--ff-space-2); flex-wrap: wrap; margin: var(--ff-space-4) 0; }
    .danger { color: var(--ff-warn); margin-left: auto; }
    .facts { display: grid; grid-template-columns: 28px 1fr; gap: var(--ff-space-3) var(--ff-space-2); margin: 0 0 var(--ff-space-4); }
    .facts dt mat-icon { color: var(--ff-text-muted); font-size: 20px; width: 20px; height: 20px; }
    .facts dd { margin: 0; line-height: 1.45; }
    .note { font-size: 14px; color: var(--ff-caution); }
    h3 { font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--ff-text-muted); margin: var(--ff-space-4) 0 var(--ff-space-2); }
    .desc { margin: 0; white-space: pre-line; }
    .failed { display: flex; gap: var(--ff-space-2); padding: var(--ff-space-3); border-radius: var(--ff-radius-control); background: var(--ff-danger-soft); color: var(--ff-warn); margin-top: var(--ff-space-3); }
    .timeline { list-style: none; margin: 0; padding: 0; }
    .timeline li { position: relative; display: flex; gap: var(--ff-space-3); padding-bottom: var(--ff-space-4); }
    .timeline li:not(:last-child)::before { content: ''; position: absolute; left: 5px; top: 14px; bottom: 0; width: 2px; background: var(--ff-border); }
    .dot { flex: 0 0 12px; height: 12px; margin-top: 5px; border-radius: 50%; background: var(--c, var(--ff-status-created)); }
    [data-status=Assigned] { --c: var(--ff-status-assigned); }
    [data-status=Started] { --c: var(--ff-status-started); }
    [data-status=Completed] { --c: var(--ff-status-completed); }
    [data-status=Failed] { --c: var(--ff-status-failed); }
    .small { font-size: 13px; }
    .reason { font-style: italic; margin-top: 2px; }
    .report { display: grid; gap: var(--ff-space-2); margin-bottom: var(--ff-space-4); }
    .report p { margin: 0; }
    .photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--ff-space-2); }
    .photo { padding: 0; border: 1px solid var(--ff-border); border-radius: var(--ff-radius-control); overflow: hidden; aspect-ratio: 1; background: var(--ff-bg-2); cursor: zoom-in; }
    .photo--zoomed { grid-column: 1 / -1; aspect-ratio: auto; cursor: zoom-out; }
    .photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .photo--zoomed img { object-fit: contain; max-height: 60vh; }
    .sig { display: grid; justify-items: start; gap: 4px; }
    .sig img { max-width: 100%; height: 110px; object-fit: contain; border: 1px solid var(--ff-border); border-radius: var(--ff-radius-control); background: #fff; }
  `,
})
export class JobDetailDialog implements OnInit {
  protected readonly id = inject<number>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<JobDetailDialog>);
  private readonly api = inject(JobsApi);
  protected readonly commands = inject(JobCommands);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly labels = STATUS_LABELS;
  protected readonly hhmm = hhmm;
  protected readonly date = fromIsoDate;
  protected readonly state = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly job = signal<Job | null>(null);
  protected readonly history = signal<JobHistoryEntry[]>([]);
  protected readonly report = signal<JobReport | null>(null);
  protected readonly zoomed = signal<number | null>(null);
  protected readonly editable = computed(() => ['Created', 'Assigned'].includes(this.job()?.status ?? ''));

  ngOnInit(): void {
    this.load();
    // after any change (here or elsewhere) show the fresh state
    this.commands.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  load(): void {
    if (!this.job()) this.state.set('loading');
    forkJoin({ job: this.api.get(this.id), history: this.api.history(this.id) }).subscribe({
      next: ({ job, history }) => {
        this.job.set(job);
        this.history.set(history);
        this.state.set('ready');
        const report$: Observable<JobReport | null> = job.hasReport ? this.api.report(job.id) : of(null);
        report$.subscribe({ next: (r) => this.report.set(r), error: () => this.report.set(null) });
      },
      error: (e) => { this.error.set(problemMessage(e)); this.state.set('error'); },
    });
  }

  protected remove(j: Job): void {
    this.commands.delete(j).subscribe((deleted) => { if (deleted) this.ref.close(); });
  }
}

/** Opens the panel docked on the right. */
export function openJobDetail(dialog: import('@angular/material/dialog').MatDialog, id: number) {
  return dialog.open(JobDetailDialog, {
    data: id, position: { right: '0', top: '0' }, height: '100dvh', width: '480px', maxWidth: '100vw',
    panelClass: 'ff-side-panel', autoFocus: false,
  });
}
