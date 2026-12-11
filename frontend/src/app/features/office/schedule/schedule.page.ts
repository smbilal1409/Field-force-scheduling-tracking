import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { problemMessage } from '../../../core/api/problem';
import { Job } from '../../../core/models/job';
import { User } from '../../../core/models/user';
import { addDays, fromIsoDate, hhmm, hours, startOfWeek, toIsoDate } from '../../../core/util/dates';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { PriorityBadge } from '../../../shared/ui/status-chip/status-chip';
import { StaffApi } from '../staff/staff.api';
import { JobCommands } from '../jobs/job-commands.service';
import { openJobDetail } from '../jobs/job-detail.dialog';
import { JobsApi } from '../jobs/jobs.api';

type View = 'day' | 'week';

/** Day view layout constants: the visible working day. */
const DAY_START = 7;
const DAY_END = 20;

interface PlacedJob {
  job: Job;
  left: number;   // % of the timeline
  width: number;  // %
  lane: number;   // stacked row when jobs overlap
}

interface StaffRow {
  user: User;
  jobs: PlacedJob[];
  lanes: number;
}

/**
 * The planner's main screen.
 *  - Day view: one row per field worker on an hour timeline; unassigned jobs sit in a tray at the
 *    top and can be DRAGGED onto a person to assign them (or use the Assign button).
 *  - Week view: staff × Monday–Sunday with compact job cards; the unassigned row is highlighted.
 * Clicking any job opens the detail panel. Every change goes through JobCommands, so conflicts
 * with another planner are handled the same way everywhere.
 */
@Component({
  selector: 'app-schedule-page',
  imports: [
    DatePipe, FormsModule, StateView, PriorityBadge, CdkDropListGroup, CdkDropList, CdkDrag,
    MatButtonModule, MatButtonToggleModule, MatDatepickerModule, MatIconModule, MatTooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './schedule.page.html',
  styleUrl: './schedule.page.scss',
})
export class SchedulePage implements OnInit, OnDestroy {
  private readonly jobsApi = inject(JobsApi);
  private readonly staffApi = inject(StaffApi);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly commands = inject(JobCommands);

  protected readonly hhmm = hhmm;
  protected readonly hoursList = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i);

  protected readonly view = signal<View>('day');
  protected readonly date = signal(new Date());
  protected readonly state = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly staff = signal<User[]>([]);
  protected readonly jobs = signal<Job[]>([]);
  protected readonly now = signal(new Date());
  private timer?: ReturnType<typeof setInterval>;

  // ---------- derived

  protected readonly weekDays = computed(() => {
    const start = startOfWeek(this.date());
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  });

  protected readonly rangeLabel = computed(() => {
    if (this.view() === 'day') return this.date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const d = this.weekDays();
    return `${d[0]!.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${d[6]!.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  });

  protected readonly isToday = computed(() => toIsoDate(this.date()) === toIsoDate(this.now()));

  /** Unassigned jobs of the visible day (day view tray). */
  protected readonly unassigned = computed(() =>
    this.jobs().filter((j) => j.status === 'Created' && j.scheduledDate === toIsoDate(this.date())));

  protected readonly dayRows = computed<StaffRow[]>(() => {
    const day = toIsoDate(this.date());
    return this.staff().map((user) => {
      const theirs = this.jobs().filter((j) => j.assignedUserId === user.id && j.scheduledDate === day);
      const placed = placeInLanes(theirs);
      return { user, jobs: placed, lanes: Math.max(1, ...placed.map((p) => p.lane + 1)) };
    });
  });

  /** "Now" line position on today's timeline (null if outside the visible hours). */
  protected readonly nowLeft = computed(() => {
    if (!this.isToday()) return null;
    const h = this.now().getHours() + this.now().getMinutes() / 60;
    return h < DAY_START || h > DAY_END ? null : ((h - DAY_START) / (DAY_END - DAY_START)) * 100;
  });

  protected readonly weekCells = computed(() => {
    const byKey = new Map<string, Job[]>();
    for (const j of this.jobs()) {
      const key = `${j.assignedUserId ?? 'none'}|${j.scheduledDate}`;
      byKey.set(key, [...(byKey.get(key) ?? []), j]);
    }
    return byKey;
  });

  protected readonly summary = computed(() => {
    const day = toIsoDate(this.date());
    const list = this.view() === 'day' ? this.jobs().filter((j) => j.scheduledDate === day) : this.jobs();
    return {
      total: list.length,
      unassigned: list.filter((j) => j.status === 'Created').length,
      overdue: list.filter((j) => j.isOverdue).length,
      conflicts: this.view() === 'day' ? this.dayRows().filter((row) => row.lanes > 1).length : 0,
    };
  });

  // ---------- lifecycle

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('view') === 'week') this.view.set('week');
    if (qp.get('date')) this.date.set(fromIsoDate(qp.get('date')!));

    this.commands.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(true));
    this.timer = setInterval(() => this.now.set(new Date()), 60_000);
    this.load();
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  load(quiet = false): void {
    if (!quiet) this.state.set('loading');
    const [from, to] = this.view() === 'day'
      ? [toIsoDate(this.date()), toIsoDate(this.date())]
      : [toIsoDate(this.weekDays()[0]!), toIsoDate(this.weekDays()[6]!)];
    forkJoin({
      staff: this.staffApi.list({ role: 'FieldStaff', active: true, page: 1, pageSize: 100 }),
      jobs: this.jobsApi.list({ from, to, pageSize: 500 }),
    }).subscribe({
      next: ({ staff, jobs }) => { this.staff.set(staff.items); this.jobs.set(jobs.items); this.state.set('ready'); },
      error: (e) => { this.error.set(problemMessage(e)); this.state.set('error'); },
    });
    // keep the URL shareable: /office/schedule?view=week&date=2026-12-07
    void this.router.navigate([], { queryParams: { view: this.view(), date: toIsoDate(this.date()) }, replaceUrl: true });
  }

  // ---------- navigation

  protected setView(v: View): void { this.view.set(v); this.load(); }
  protected step(direction: -1 | 1): void { this.date.set(addDays(this.date(), direction * (this.view() === 'day' ? 1 : 7))); this.load(); }
  protected goToday(): void { this.date.set(new Date()); this.load(); }
  protected pickDate(d: Date | null): void { if (d) { this.date.set(d); this.load(); } }
  protected openDay(d: Date): void { this.date.set(d); this.view.set('day'); this.load(); }

  // ---------- actions

  protected open(job: Job): void { openJobDetail(this.dialog, job.id); }

  protected newJob(userId: number | null = null, day: Date = this.date()): void {
    this.commands.create({ date: toIsoDate(day), assignedUserId: userId });
  }

  /** A job card was dropped on a staff row (day view) or a staff cell (week view). */
  protected dropped(event: CdkDragDrop<number | null, any> | CdkDragDrop<number, any>): void {
    const job = event.item.data as Job;
    const userId = event.container.data;
    if (userId === null || userId === job.assignedUserId) return;
    if (!job.allowedActions.includes('Assign')) return;
    this.commands.assign(job, userId);
  }

  /** Only jobs that can still be (re)assigned can be dragged. */
  protected canDrag(job: Job): boolean {
    return job.allowedActions.includes('Assign');
  }

  protected cell(userId: number | null, day: Date): Job[] {
    return this.weekCells().get(`${userId ?? 'none'}|${toIsoDate(day)}`) ?? [];
  }

  protected isSameDay(a: Date, b: Date): boolean { return toIsoDate(a) === toIsoDate(b); }

  protected initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
  }

  protected dayJobCount(userId: number): number {
    return this.dayRows().find((r) => r.user.id === userId)?.jobs.length ?? 0;
  }
}

/**
 * Positions jobs on the timeline and stacks overlapping ones in separate lanes
 * (greedy interval partitioning: put each job in the first lane that is free at its start time).
 */
function placeInLanes(jobs: Job[]): PlacedJob[] {
  const span = DAY_END - DAY_START;
  const sorted = [...jobs].sort((a, b) => a.windowStart.localeCompare(b.windowStart));
  const laneEnds: number[] = [];
  return sorted.map((job) => {
    const start = Math.max(hours(job.windowStart), DAY_START);
    const end = Math.min(Math.max(hours(job.windowEnd), start + 0.25), DAY_END);
    let lane = laneEnds.findIndex((e) => e <= start);
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(end); } else laneEnds[lane] = end;
    return { job, lane, left: ((start - DAY_START) / span) * 100, width: Math.max(((end - start) / span) * 100, 3) };
  });
}
