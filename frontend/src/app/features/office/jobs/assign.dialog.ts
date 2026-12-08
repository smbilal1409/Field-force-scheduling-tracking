import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { forkJoin } from 'rxjs';
import { problemMessage } from '../../../core/api/problem';
import { Job } from '../../../core/models/job';
import { User } from '../../../core/models/user';
import { hhmm } from '../../../core/util/dates';
import { StaffApi } from '../staff/staff.api';
import { JobsApi } from './jobs.api';

interface Candidate {
  user: User;
  jobs: Job[];          // their other jobs that day
  clash: Job | null;    // one that overlaps this job's window
}

/**
 * Choose who does the job. For each person it shows their other jobs that day and warns about a
 * time clash – the brief has no skills matching or route optimisation, but a planner should not
 * double-book someone by accident. Returns the chosen user id; the caller performs the assignment.
 */
@Component({
  selector: 'app-assign-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ job.assignedUserId ? 'Reassign' : 'Assign' }} “{{ job.title }}”</h2>
    <mat-dialog-content>
      <p class="ff-muted when">{{ job.scheduledDate }} · {{ hhmm(job.windowStart) }}–{{ hhmm(job.windowEnd) }} · {{ job.site.name }}</p>
      @if (loading()) {
        <div class="center"><mat-spinner diameter="32" /></div>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      } @else if (candidates().length === 0) {
        <p class="ff-muted">There are no active field staff. Add someone on the Staff page first.</p>
      } @else {
        <ul class="list" role="listbox" aria-label="Field staff">
          @for (c of candidates(); track c.user.id) {
            <li role="option" [attr.aria-selected]="selected() === c.user.id" tabindex="0"
                [class.selected]="selected() === c.user.id" [class.current]="c.user.id === job.assignedUserId"
                (click)="selected.set(c.user.id)" (keydown.enter)="selected.set(c.user.id)" (keydown.space)="selected.set(c.user.id); $event.preventDefault()">
              <span class="avatar">{{ initials(c.user.fullName) }}</span>
              <span class="text">
                <strong>{{ c.user.fullName }} @if (c.user.id === job.assignedUserId) { <span class="ff-muted">(current)</span> }</strong>
                <span class="ff-muted small">
                  {{ c.jobs.length === 0 ? 'Free all day' : c.jobs.length + ' other job' + (c.jobs.length === 1 ? '' : 's') + ' that day' }}
                </span>
                @if (c.clash) {
                  <span class="clash"><mat-icon>warning_amber</mat-icon>Overlaps “{{ c.clash.title }}” {{ hhmm(c.clash.windowStart) }}–{{ hhmm(c.clash.windowEnd) }}</span>
                }
              </span>
              @if (selected() === c.user.id) { <mat-icon class="tick">check_circle</mat-icon> }
            </li>
          }
        </ul>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancel</button>
      <button mat-flat-button [disabled]="!canConfirm()" (click)="ref.close(selected())">
        {{ selectedClash() ? 'Assign anyway' : 'Assign' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .when { margin: 0 0 var(--ff-space-3); }
    .center { display: grid; place-items: center; padding: var(--ff-space-5); }
    .error { color: var(--ff-warn); }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--ff-space-1); max-height: 52vh; overflow: auto; }
    li { display: flex; align-items: center; gap: var(--ff-space-3); padding: var(--ff-space-3); min-height: 56px;
         border: 1px solid var(--ff-border); border-radius: var(--ff-radius-control); cursor: pointer; }
    li:hover { background: var(--ff-surface-hover); }
    li.selected { border-color: var(--ff-accent); background: var(--ff-primary-soft); }
    li:focus-visible { outline: 3px solid color-mix(in srgb, var(--ff-primary) 45%, transparent); }
    .avatar { display: grid; place-items: center; flex: 0 0 36px; height: 36px; border-radius: 50%; background: var(--ff-primary-soft); color: var(--ff-primary-ink); font-weight: 600; font-size: 13px; }
    .text { display: flex; flex-direction: column; flex: 1; line-height: 1.35; }
    .small { font-size: 13px; }
    .clash { display: flex; align-items: center; gap: 4px; font-size: 13px; color: var(--ff-caution); font-weight: 500; }
    .clash mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .tick { color: var(--ff-primary); }
  `,
})
export class AssignDialog implements OnInit {
  protected readonly job = inject<Job>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<AssignDialog, number>);
  private readonly staffApi = inject(StaffApi);
  private readonly jobsApi = inject(JobsApi);

  protected readonly hhmm = hhmm;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly candidates = signal<Candidate[]>([]);
  protected readonly selected = signal<number | null>(null);

  protected readonly selectedClash = computed(() => this.candidates().find((c) => c.user.id === this.selected())?.clash ?? null);
  protected readonly canConfirm = computed(() => this.selected() !== null && this.selected() !== this.job.assignedUserId);

  ngOnInit(): void {
    forkJoin({
      staff: this.staffApi.list({ role: 'FieldStaff', active: true, page: 1, pageSize: 100 }),
      jobs: this.jobsApi.list({ from: this.job.scheduledDate, to: this.job.scheduledDate, pageSize: 500 }),
    }).subscribe({
      next: ({ staff, jobs }) => {
        const others = jobs.items.filter((j) => j.id !== this.job.id && j.status !== 'Failed');
        const list = staff.items.map((user) => {
          const theirs = others.filter((j) => j.assignedUserId === user.id);
          const clash = theirs.find((j) => j.windowStart < this.job.windowEnd && this.job.windowStart < j.windowEnd) ?? null;
          return { user, jobs: theirs, clash };
        });
        // free people first, then by workload
        list.sort((a, b) => Number(!!a.clash) - Number(!!b.clash) || a.jobs.length - b.jobs.length || a.user.fullName.localeCompare(b.user.fullName));
        this.candidates.set(list);
        this.loading.set(false);
      },
      error: (e) => { this.error.set(problemMessage(e)); this.loading.set(false); },
    });
  }

  protected initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
  }
}
