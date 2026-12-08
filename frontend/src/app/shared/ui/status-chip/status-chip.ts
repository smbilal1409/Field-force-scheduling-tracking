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
    .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px 2px 6px; border-radius: 999px;
            font-size: 13px; font-weight: 600; line-height: 22px; white-space: nowrap;
            color: var(--c); background: color-mix(in srgb, var(--c) 11%, white);
            box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 22%, transparent); }
    .chip mat-icon { font-size: 16px; width: 16px; height: 16px; }
    [data-status=Created] { --c: var(--ff-status-created); }
    [data-status=Assigned] { --c: var(--ff-status-assigned); }
    [data-status=Started] { --c: #b45309; }
    [data-status=Completed] { --c: var(--ff-status-completed); }
    [data-status=Failed] { --c: var(--ff-status-failed); }
    .chip--overdue { --c: var(--ff-status-failed); }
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
    .p { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; padding: 1px 8px; border-radius: 6px; }
    [data-p=Urgent] { color: #fff; background: linear-gradient(135deg, #ef4444, #b91c1c); box-shadow: 0 2px 6px -2px rgba(220, 38, 38, .6); }
    [data-p=High] { color: #9a3412; background: #ffedd5; box-shadow: inset 0 0 0 1px #fed7aa; }
    [data-p=Normal] { color: var(--ff-text-muted); background: #eef0f4; }
    [data-p=Low] { color: var(--ff-text-muted); background: transparent; border: 1px solid var(--ff-border); }
  `,
})
export class PriorityBadge {
  readonly priority = input.required<JobPriority>();
}
