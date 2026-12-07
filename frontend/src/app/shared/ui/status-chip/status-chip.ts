import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { JobPriority, JobStatus, STATUS_ICONS, STATUS_LABELS } from '../../../core/models/job';

/** The ONE way to show a job status (colour + icon + text, never colour alone). Colours: styles/_tokens.scss. */
@Component({
  selector: 'app-status-chip',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="chip" [attr.data-status]="status()">
      <mat-icon>{{ icon() }}</mat-icon>{{ label() }}
    </span>
    @if (overdue()) { <span class="chip chip--overdue"><mat-icon>schedule</mat-icon>Overdue</span> }
  `,
  styles: `
    :host { display: inline-flex; gap: 6px; flex-wrap: wrap; }
    .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px 2px 7px; border-radius: 999px;
            font-size: 13px; font-weight: 600; line-height: 22px; white-space: nowrap;
            color: var(--ink); background: var(--bg); }
    .chip mat-icon { font-size: 16px; width: 16px; height: 16px; }
    [data-status=Created] { --ink: var(--ff-status-created-ink); --bg: var(--ff-status-created-bg); }
    [data-status=Assigned] { --ink: var(--ff-status-assigned-ink); --bg: var(--ff-status-assigned-bg); }
    [data-status=Started] { --ink: var(--ff-status-started-ink); --bg: var(--ff-status-started-bg); }
    [data-status=Completed] { --ink: var(--ff-status-completed-ink); --bg: var(--ff-status-completed-bg); }
    [data-status=Failed] { --ink: var(--ff-status-failed-ink); --bg: var(--ff-status-failed-bg); }
    .chip--overdue { --ink: var(--ff-status-failed-ink); --bg: transparent; box-shadow: inset 0 0 0 1px var(--ff-status-failed-line); }
  `,
})
export class StatusChip {
  readonly status = input.required<JobStatus>();
  readonly overdue = input(false);
  protected readonly label = computed(() => STATUS_LABELS[this.status()]);
  protected readonly icon = computed(() => STATUS_ICONS[this.status()]);
}

/** Priority: only High/Urgent draw attention; Normal/Low stay quiet. */
@Component({
  selector: 'app-priority-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="p" [attr.data-p]="priority()">{{ priority() }}</span>`,
  styles: `
    .p { display: inline-block; font-size: 12px; font-weight: 600; letter-spacing: .02em; padding: 1px 10px; border-radius: 999px; line-height: 20px; }
    [data-p=Urgent] { color: var(--ff-status-failed-ink); background: var(--ff-status-failed-bg); }
    [data-p=High] { color: var(--ff-status-started-ink); background: var(--ff-status-started-bg); }
    [data-p=Normal] { color: var(--ff-status-created-ink); background: var(--ff-bg-2); }
    [data-p=Low] { color: var(--ff-text-muted); background: transparent; box-shadow: inset 0 0 0 1px var(--ff-border); }
  `,
})
export class PriorityBadge {
  readonly priority = input.required<JobPriority>();
}
