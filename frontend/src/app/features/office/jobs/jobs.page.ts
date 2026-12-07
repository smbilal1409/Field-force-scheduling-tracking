import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { problemMessage } from '../../../core/api/problem';
import { Job, JobStatus, STATUS_LABELS } from '../../../core/models/job';
import { User } from '../../../core/models/user';
import { addDays, fromIsoDate, hhmm, toIsoDate } from '../../../core/util/dates';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { PriorityBadge, StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { StaffApi } from '../staff/staff.api';
import { JobCommands } from './job-commands.service';
import { openJobDetail } from './job-detail.dialog';
import { JobsApi } from './jobs.api';

const ALL_STATUSES: JobStatus[] = ['Created', 'Assigned', 'Started', 'Completed', 'Failed'];

/** Searchable list of jobs: date range, status chips, staff, overdue-only. Click a row for details. */
@Component({
  selector: 'app-jobs-page',
  imports: [
    FormsModule, PageHeader, StateView, StatusChip, PriorityBadge, MatTableModule, MatPaginatorModule, MatButtonModule,
    MatChipsModule, MatDatepickerModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatIconModule, MatTooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header heading="Jobs" subtitle="Every job, filterable by date, status and staff member">
      <button mat-flat-button (click)="commands.create()"><mat-icon>add_task</mat-icon> New job</button>
    </app-page-header>

    <section class="ff-card table-card">
      <div class="filters">
        <mat-form-field class="search" subscriptSizing="dynamic">
          <mat-icon matPrefix>search</mat-icon>
          <mat-label>Search title, site, customer or person</mat-label>
          <input matInput [ngModel]="search()" (ngModelChange)="search$.next($event)" />
        </mat-form-field>
        <mat-form-field subscriptSizing="dynamic" class="range">
          <mat-label>Dates</mat-label>
          <mat-date-range-input [rangePicker]="rp">
            <input matStartDate [ngModel]="from()" (ngModelChange)="from.set($event)" placeholder="From" />
            <input matEndDate [ngModel]="to()" (ngModelChange)="to.set($event); $event && reset()" placeholder="To" />
          </mat-date-range-input>
          <mat-datepicker-toggle matIconSuffix [for]="rp" />
          <mat-date-range-picker #rp />
        </mat-form-field>
        <mat-form-field subscriptSizing="dynamic" class="staff">
          <mat-label>Staff member</mat-label>
          <mat-select [ngModel]="staffId()" (ngModelChange)="staffId.set($event); reset()">
            <mat-option [value]="null">Anyone</mat-option>
            <mat-option [value]="-1">Unassigned only</mat-option>
            @for (u of staff(); track u.id) { <mat-option [value]="u.id">{{ u.fullName }}</mat-option> }
          </mat-select>
        </mat-form-field>
      </div>
      <div class="chips">
        <mat-chip-listbox multiple aria-label="Status filter" [ngModel]="statuses()" (ngModelChange)="statuses.set($event); reset()">
          @for (s of allStatuses; track s) { <mat-chip-option [value]="s">{{ labels[s] }}</mat-chip-option> }
        </mat-chip-listbox>
        <mat-chip-listbox aria-label="Overdue filter" [ngModel]="overdue() ? 'overdue' : null" (ngModelChange)="overdue.set($event === 'overdue'); reset()">
          <mat-chip-option value="overdue" class="overdue-chip"><mat-icon matChipAvatar>schedule</mat-icon>Overdue only</mat-chip-option>
        </mat-chip-listbox>
      </div>

      <app-state-view [state]="state()" [empty]="rows().length === 0" [error]="error()" (retry)="load()"
                      loadingText="Loading jobs…" emptyIcon="assignment_turned_in" emptyTitle="No jobs match these filters"
                      emptyText="Change the dates or filters, or create a new job.">
        <button empty-action mat-stroked-button (click)="commands.create()">New job</button>
        <div class="table-scroll">
          <table mat-table [dataSource]="rows()" class="table">
            <ng-container matColumnDef="when">
              <th mat-header-cell *matHeaderCellDef>When</th>
              <td mat-cell *matCellDef="let j" class="when">
                <strong>{{ dayLabel(j.scheduledDate) }}</strong><br><span class="ff-muted">{{ hhmm(j.windowStart) }}–{{ hhmm(j.windowEnd) }}</span>
              </td>
            </ng-container>
            <ng-container matColumnDef="job">
              <th mat-header-cell *matHeaderCellDef>Job</th>
              <td mat-cell *matCellDef="let j">
                <div class="title">{{ j.title }} <app-priority-badge [priority]="j.priority" /></div>
                <div class="ff-muted sub">{{ j.site.customerName }} · {{ j.site.name }}</div>
              </td>
            </ng-container>
            <ng-container matColumnDef="who">
              <th mat-header-cell *matHeaderCellDef>Assigned to</th>
              <td mat-cell *matCellDef="let j">
                @if (j.assignedUserName) { {{ j.assignedUserName }} }
                @else { <button mat-stroked-button class="assign-btn" (click)="$event.stopPropagation(); commands.chooseAndAssign(j)"><mat-icon>person_add</mat-icon>Assign</button> }
              </td>
            </ng-container>
            <ng-container matColumnDef="status">
              <th mat-header-cell *matHeaderCellDef>Status</th>
              <td mat-cell *matCellDef="let j"><app-status-chip [status]="j.status" [overdue]="j.isOverdue" /></td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="columns"></tr>
            <tr mat-row *matRowDef="let row; columns: columns" class="clickable" tabindex="0"
                (click)="open(row)" (keydown.enter)="open(row)"></tr>
          </table>
        </div>
      </app-state-view>
      @if (state() === 'ready' && total() > 0) {
        <mat-paginator [length]="total()" [pageIndex]="page() - 1" [pageSize]="pageSize()" [pageSizeOptions]="[25, 50, 100]" (page)="onPage($event)" />
      }
    </section>
  `,
  styleUrl: '../../../shared/ui/list-page.scss',
  styles: `
    .range { width: 250px; } .staff { width: 200px; }
    .chips { display: flex; gap: var(--ff-space-3); flex-wrap: wrap; padding: var(--ff-space-3) var(--ff-space-5); border-bottom: 1px solid var(--ff-border); background: var(--ff-surface); }
    @media (max-width: 759.98px) { .chips { padding: var(--ff-space-3); } .range, .staff { width: 100%; } }
    .when { white-space: nowrap; }
    .title { font-weight: 600; display: flex; align-items: center; gap: var(--ff-space-2); flex-wrap: wrap; }
    .sub { font-size: 14px; }
    .clickable { cursor: pointer; }
    .assign-btn { height: 34px; }
  `,
})
export class JobsPage implements OnInit {
  private readonly api = inject(JobsApi);
  private readonly staffApi = inject(StaffApi);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly commands = inject(JobCommands);

  protected readonly labels = STATUS_LABELS;
  protected readonly allStatuses = ALL_STATUSES;
  protected readonly hhmm = hhmm;
  protected readonly columns = ['when', 'job', 'who', 'status'];

  protected readonly search = signal('');
  protected readonly from = signal<Date | null>(addDays(new Date(), -1));
  protected readonly to = signal<Date | null>(addDays(new Date(), 6));
  protected readonly statuses = signal<JobStatus[]>([]);
  protected readonly staffId = signal<number | null>(null);
  protected readonly overdue = signal(false);
  protected readonly page = signal(1);
  protected readonly pageSize = signal(50);

  protected readonly staff = signal<User[]>([]);
  protected readonly state = signal<LoadState>('loading');
  protected readonly rows = signal<Job[]>([]);
  protected readonly total = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly search$ = new Subject<string>();
  private readonly today = toIsoDate(new Date());

  ngOnInit(): void {
    // links from the dashboard (M10): /office/jobs?status=Started or ?overdue=true or ?unassigned=true
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('overdue') === 'true') { this.overdue.set(true); this.from.set(null); this.to.set(null); }
    if (qp.get('unassigned') === 'true') this.staffId.set(-1);
    if (qp.getAll('status').length) this.statuses.set(qp.getAll('status') as JobStatus[]);
    if (qp.get('date')) { this.from.set(fromIsoDate(qp.get('date')!)); this.to.set(fromIsoDate(qp.get('date')!)); }

    this.search$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.search.set(t);
      this.reset();
    });
    this.commands.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.staffApi.list({ role: 'FieldStaff', active: true, page: 1, pageSize: 100 }).subscribe((r) => this.staff.set(r.items));
    this.load();
  }

  protected reset(): void {
    this.page.set(1);
    this.load();
  }

  load(): void {
    this.state.set('loading');
    const sid = this.staffId();
    this.api.list({
      search: this.search().trim(),
      from: this.from() ? toIsoDate(this.from()!) : null,
      to: this.to() ? toIsoDate(this.to()!) : null,
      status: this.statuses(),
      assignedUserId: sid && sid > 0 ? sid : null,
      unassigned: sid === -1 ? true : null,
      overdue: this.overdue() || null,
      page: this.page(),
      pageSize: this.pageSize(),
    }).subscribe({
      next: (r) => { this.rows.set(r.items); this.total.set(r.total); this.state.set('ready'); },
      error: (e) => { this.error.set(problemMessage(e)); this.state.set('error'); },
    });
  }

  protected onPage(e: PageEvent): void { this.page.set(e.pageIndex + 1); this.pageSize.set(e.pageSize); this.load(); }
  protected open(job: Job): void { openJobDetail(this.dialog, job.id); }

  protected dayLabel(iso: string): string {
    if (iso === this.today) return 'Today';
    if (iso === toIsoDate(addDays(new Date(), 1))) return 'Tomorrow';
    if (iso === toIsoDate(addDays(new Date(), -1))) return 'Yesterday';
    return fromIsoDate(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }
}
