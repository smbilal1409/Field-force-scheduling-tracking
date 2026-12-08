import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { problemMessage } from '../../../core/api/problem';
import { AuthService } from '../../../core/auth/auth.service';
import { Job } from '../../../core/models/job';
import { Outbox } from '../../../core/offline/outbox.service';
import { applyPending } from '../../../core/offline/pending-overlay';
import { hhmm } from '../../../core/util/dates';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { PriorityBadge, StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { FieldJobsApi } from '../field-jobs.api';

/**
 * Field home: today's jobs in the order to do them (the server sorts by time window, then priority).
 * Built for a phone held in one hand: big cards, the whole card is the tap target, the next job is
 * highlighted, progress at the top.
 */
@Component({
  selector: 'app-today-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, StateView, StatusChip, PriorityBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hello">
      <div>
        <h2>{{ greeting() }}, {{ firstName() }}</h2>
        @if (state() === 'ready' && jobs().length) {
          <p class="ff-muted">{{ done() }} of {{ jobs().length }} done{{ remaining() ? ' · ' + remaining() + ' to go' : ' – all finished 🎉' }}</p>
        }
      </div>
      <button mat-icon-button (click)="load()" [disabled]="state() === 'loading'" aria-label="Refresh"><mat-icon>refresh</mat-icon></button>
    </section>
    @if (state() === 'ready' && jobs().length) {
      <mat-progress-bar mode="determinate" [value]="(done() / jobs().length) * 100" aria-label="Progress today" />
    }

    <app-state-view [state]="state()" [empty]="jobs().length === 0" [error]="error()" (retry)="load()"
                    loadingText="Loading your jobs…" errorTitle="Could not load your jobs"
                    emptyIcon="beach_access" emptyTitle="No jobs today" emptyText="Nothing is scheduled for you today. Check again later or ask your planner.">
      <ol class="list">
        @for (j of jobs(); track j.id) {
          <li>
            <a class="card" [routerLink]="['/field/jobs', j.id]" [class.card--next]="j.id === nextId()" [class.card--done]="finished(j)"
               [attr.aria-label]="j.title + ' at ' + j.site.name + ', ' + hhmm(j.windowStart) + ' to ' + hhmm(j.windowEnd)">
              @if (j.id === nextId()) { <span class="next-label"><mat-icon>near_me</mat-icon>{{ j.status === 'Started' ? 'In progress' : 'Up next' }}</span> }
              <div class="card__top">
                <span class="time">{{ hhmm(j.windowStart) }}–{{ hhmm(j.windowEnd) }}</span>
                <app-status-chip [status]="j.status" [overdue]="j.isOverdue" />
              </div>
              <h3>{{ j.title }}</h3>
              <p class="site"><mat-icon>place</mat-icon><span><strong>{{ j.site.customerName }}</strong> · {{ j.site.name }}<br>{{ j.site.address }}</span></p>
              <div class="card__bottom">
                @if (j.priority === 'High' || j.priority === 'Urgent') { <app-priority-badge [priority]="j.priority" /> }
                <span class="open">Open <mat-icon>chevron_right</mat-icon></span>
              </div>
            </a>
          </li>
        }
      </ol>
    </app-state-view>
  `,
  styles: `
    .hello { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--ff-space-2); margin-bottom: var(--ff-space-2); }
    .hello h2 { font-size: 24px; font-weight: 800; letter-spacing: -0.025em; }
    .hello p { margin: 2px 0 0; }
    mat-progress-bar { border-radius: 4px; margin-bottom: var(--ff-space-4); }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--ff-space-3); }
    .card {
      position: relative; display: block; padding: var(--ff-space-4); border-radius: var(--ff-radius-card);
      background: var(--ff-surface); border: 1px solid var(--ff-border); box-shadow: var(--ff-shadow-card);
      color: inherit; text-decoration: none; -webkit-tap-highlight-color: transparent;
      transition: transform var(--ff-dur-fast) var(--ff-ease), box-shadow var(--ff-dur) var(--ff-ease), border-color var(--ff-dur) var(--ff-ease);
      animation: ff-fade-up var(--ff-dur-slow) var(--ff-ease) both;
    }
    .list li:nth-child(2) .card { animation-delay: 40ms; } .list li:nth-child(3) .card { animation-delay: 80ms; } .list li:nth-child(n+4) .card { animation-delay: 120ms; }
    .card:active { transform: scale(.985); background: var(--ff-surface-2); }
    @media (hover: hover) { .card:hover { box-shadow: var(--ff-shadow-raised); border-color: color-mix(in srgb, var(--ff-primary) 25%, var(--ff-border)); } }
    .card--next { border: 2px solid var(--ff-primary); padding-top: 34px; box-shadow: 0 14px 32px -14px rgba(79, 70, 229, .45);
                  background: linear-gradient(180deg, var(--ff-primary-soft) 0%, var(--ff-surface) 46%); }
    .card--done { opacity: .65; }
    .next-label { position: absolute; top: 0; left: 0; display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px;
                  border-radius: 14px 0 12px 0; background: var(--ff-gradient-brand); color: #fff; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
    .next-label mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .card__top { display: flex; justify-content: space-between; align-items: center; gap: var(--ff-space-2); flex-wrap: wrap; }
    .time { font-family: var(--ff-font-display); font-size: 19px; font-weight: 800; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
    h3 { font-size: 18px; font-weight: 700; margin: var(--ff-space-2) 0 var(--ff-space-1); }
    .site { display: flex; gap: var(--ff-space-2); margin: 0; color: var(--ff-text-muted); font-size: 15px; line-height: 1.4; }
    .site mat-icon { flex: 0 0 auto; color: var(--ff-primary); }
    .site strong { color: var(--ff-text); font-weight: 600; }
    .card__bottom { display: flex; align-items: center; justify-content: space-between; margin-top: var(--ff-space-3); min-height: 24px; }
    .open { display: inline-flex; align-items: center; margin-left: auto; color: var(--ff-primary); font-weight: 600; }
  `,
})
export class TodayPage implements OnInit {
  private readonly api = inject(FieldJobsApi);
  private readonly auth = inject(AuthService);
  private readonly outbox = inject(Outbox);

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

  protected finished(j: Job): boolean {
    return j.status === 'Completed' || j.status === 'Failed';
  }
}
