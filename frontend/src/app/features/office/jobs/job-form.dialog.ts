import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { applyServerErrors, problemMessage } from '../../../core/api/problem';
import { Customer, Site } from '../../../core/models/customer';
import { Job, JobPriority, PRIORITIES } from '../../../core/models/job';
import { User } from '../../../core/models/user';
import { fromIsoDate, hhmm, toIsoDate } from '../../../core/util/dates';
import { fieldError } from '../../../shared/forms/field-error';
import { CustomersApi } from '../customers/customers.api';
import { StaffApi } from '../staff/staff.api';
import { JobsApi } from './jobs.api';

export interface JobFormData {
  job: Job | null;                                   // null = create
  defaults?: { date?: string; assignedUserId?: number | null; start?: string };
}

/** End must be after start – same rule as the server's CreateJobValidator. */
function windowOrder(group: AbstractControl): ValidationErrors | null {
  const s = group.get('windowStart')?.value as string;
  const e = group.get('windowEnd')?.value as string;
  return s && e && e <= s ? { windowOrder: true } : null;
}

@Component({
  selector: 'app-job-form-dialog',
  imports: [
    ReactiveFormsModule, MatDialogModule, MatButtonModule, MatButtonToggleModule, MatDatepickerModule, MatFormFieldModule,
    MatInputModule, MatSelectModule, MatIconModule, MatProgressSpinnerModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ job ? 'Edit job' : 'New job' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content class="fields">
        @if (banner(); as m) { <div class="banner" role="alert"><mat-icon>error_outline</mat-icon>{{ m }}</div> }

        <mat-form-field>
          <mat-label>What needs doing?</mat-label>
          <input matInput formControlName="title" placeholder="e.g. Lift inspection" maxlength="150" />
          <mat-error>{{ err('title') }}</mat-error>
        </mat-form-field>

        <div class="row">
          <mat-form-field>
            <mat-label>Customer</mat-label>
            <mat-select formControlName="customerId" (selectionChange)="loadSites($event.value)">
              @for (c of customers(); track c.id) { <mat-option [value]="c.id">{{ c.name }}</mat-option> }
            </mat-select>
            <mat-error>Choose a customer.</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Site</mat-label>
            <mat-select formControlName="siteId">
              @for (s of sites(); track s.id) { <mat-option [value]="s.id">{{ s.name }} – {{ s.addressLine }}</mat-option> }
            </mat-select>
            @if (!form.controls.customerId.value) { <mat-hint>Choose the customer first.</mat-hint> }
            <mat-error>{{ err('siteId') || 'Choose a site.' }}</mat-error>
          </mat-form-field>
        </div>

        <div class="row row--3">
          <mat-form-field>
            <mat-label>Date</mat-label>
            <input matInput [matDatepicker]="picker" formControlName="scheduledDate" />
            <mat-datepicker-toggle matIconSuffix [for]="picker" />
            <mat-datepicker #picker />
            <mat-error>{{ err('scheduledDate') || 'Choose a date.' }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>From</mat-label>
            <input matInput type="time" formControlName="windowStart" step="900" />
            <mat-error>{{ err('windowStart') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>To</mat-label>
            <input matInput type="time" formControlName="windowEnd" step="900" />
            <mat-error>{{ err('windowEnd') }}</mat-error>
          </mat-form-field>
        </div>
        @if (form.hasError('windowOrder') && form.controls.windowEnd.touched) {
          <p class="inline-error" role="alert">The end time must be after the start time.</p>
        }

        <div class="priority">
          <span class="label">Priority</span>
          <mat-button-toggle-group formControlName="priority" aria-label="Priority" hideSingleSelectionIndicator>
            @for (p of priorities; track p) { <mat-button-toggle [value]="p">{{ p }}</mat-button-toggle> }
          </mat-button-toggle-group>
        </div>

        @if (!job) {
          <mat-form-field>
            <mat-label>Assign to (optional)</mat-label>
            <mat-select formControlName="assignedUserId">
              <mat-option [value]="null">Leave unassigned</mat-option>
              @for (u of staff(); track u.id) { <mat-option [value]="u.id">{{ u.fullName }}</mat-option> }
            </mat-select>
            <mat-hint>You can also assign later from the schedule.</mat-hint>
            <mat-error>{{ err('assignedUserId') }}</mat-error>
          </mat-form-field>
        }

        <mat-form-field>
          <mat-label>Instructions for the engineer (optional)</mat-label>
          <textarea matInput formControlName="description" rows="3" maxlength="2000"></textarea>
          <mat-hint align="end">{{ form.controls.description.value.length }}/2000</mat-hint>
          <mat-error>{{ err('description') }}</mat-error>
        </mat-form-field>
      </mat-dialog-content>

      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="saving()">Cancel</button>
        <button mat-flat-button type="submit" class="submit" [disabled]="saving()">
          @if (saving()) { <mat-spinner diameter="18" /> } @else { {{ job ? 'Save changes' : 'Create job' }} }
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .fields { display: grid; gap: var(--ff-space-1); padding-top: var(--ff-space-2) !important; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ff-space-3); }
    .row--3 { grid-template-columns: 1.4fr 1fr 1fr; }
    @media (max-width: 599.98px) { .row, .row--3 { grid-template-columns: 1fr; } }
    mat-form-field { width: 100%; }
    .priority { display: flex; align-items: center; gap: var(--ff-space-3); margin: 0 0 var(--ff-space-4); flex-wrap: wrap; }
    .label { font-size: 14px; color: var(--ff-text-muted); font-weight: 500; }
    .inline-error { color: var(--ff-warn); font-size: 13px; margin: -12px 0 var(--ff-space-2); }
    .banner { display: flex; gap: var(--ff-space-2); align-items: center; padding: var(--ff-space-3); border-radius: var(--ff-radius-control); background: var(--ff-danger-soft); color: var(--ff-warn); }
    .submit { min-width: 128px; } .submit mat-spinner { margin: 0 auto; }
  `,
})
export class JobFormDialog implements OnInit {
  private readonly data = inject<JobFormData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<JobFormDialog, Job>);
  private readonly jobsApi = inject(JobsApi);
  private readonly customersApi = inject(CustomersApi);
  private readonly staffApi = inject(StaffApi);

  protected readonly job = this.data.job;
  protected readonly priorities = PRIORITIES;
  protected readonly customers = signal<Customer[]>([]);
  protected readonly sites = signal<Site[]>([]);
  protected readonly staff = signal<User[]>([]);
  protected readonly saving = signal(false);
  protected readonly banner = signal<string | null>(null);

  private readonly d = this.data.defaults ?? {};
  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      title: [this.job?.title ?? '', [Validators.required, Validators.maxLength(150)]],
      customerId: [this.job?.site.customerId ?? (null as number | null), [Validators.required]],
      siteId: [this.job?.site.id ?? (null as number | null), [Validators.required]],
      scheduledDate: [fromIsoDate(this.job?.scheduledDate ?? this.d.date ?? toIsoDate(new Date())) as Date | null, [Validators.required]],
      windowStart: [this.job ? hhmm(this.job.windowStart) : (this.d.start ?? '09:00'), [Validators.required]],
      windowEnd: [this.job ? hhmm(this.job.windowEnd) : addHour(this.d.start ?? '09:00', 2), [Validators.required]],
      priority: [this.job?.priority ?? ('Normal' as JobPriority), [Validators.required]],
      assignedUserId: [this.d.assignedUserId ?? (null as number | null)],
      description: [this.job?.description ?? '', [Validators.maxLength(2000)]],
    },
    { validators: windowOrder },
  );

  ngOnInit(): void {
    this.customersApi.list({ active: true, pageSize: 100 }).subscribe({
      next: (r) => this.customers.set(r.items),
      error: (e) => this.banner.set(problemMessage(e)),
    });
    if (!this.job) this.staffApi.list({ role: 'FieldStaff', active: true, page: 1, pageSize: 100 }).subscribe((r) => this.staff.set(r.items));
    if (this.job) this.loadSites(this.job.site.customerId, true);
  }

  protected loadSites(customerId: number, keepSelection = false): void {
    if (!keepSelection) this.form.controls.siteId.setValue(null);
    this.sites.set([]);
    this.customersApi.sites(customerId).subscribe((r) => {
      const active = r.items.filter((s) => s.isActive || s.id === this.job?.site.id);
      this.sites.set(active);
      if (!keepSelection && active.length === 1) this.form.controls.siteId.setValue(active[0]!.id); // one site: pick it
    });
  }

  protected err(name: string): string {
    return fieldError(this.form.get(name));
  }

  protected save(): void {
    this.banner.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const body = {
      title: v.title.trim(),
      description: v.description.trim() || null,
      siteId: v.siteId!,
      scheduledDate: toIsoDate(v.scheduledDate!),
      windowStart: v.windowStart,
      windowEnd: v.windowEnd,
      priority: v.priority,
    };
    this.saving.set(true);
    const call = this.job
      ? this.jobsApi.update(this.job.id, { ...body, rowVersion: this.job.rowVersion })
      : this.jobsApi.create({ ...body, assignedUserId: v.assignedUserId });
    call.subscribe({
      next: (j) => this.ref.close(j),
      error: (e: unknown) => {
        this.saving.set(false);
        if (e instanceof HttpErrorResponse && e.status === 400) {
          const other = applyServerErrors(this.form, e);
          if (other.length) this.banner.set(other.join(' '));
          return;
        }
        this.banner.set(problemMessage(e)); // 409: someone else changed it / it has started
      },
    });
  }
}

function addHour(time: string, h: number): string {
  const [hh, mm] = time.split(':').map(Number);
  return `${String(Math.min(hh! + h, 23)).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
