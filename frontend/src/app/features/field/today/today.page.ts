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
    .hello { display:flex; align-items:center; justify-content:space-between; gap:16px; margin:0 0 18px; padding:24px 26px; border:1px solid #dfe8e3; border-radius:20px; background:linear-gradient(115deg,#fffefa 0%,#edf4ef 100%); box-shadow:var(--ff-shadow-card); }
    .hello h2 { font-size:clamp(23px,3vw,31px); font-weight:780; letter-spacing:-.04em; color:#263d45; }
    .hello p { margin:6px 0 0; font-size:14px; color:#65747a; }
    .hello button { background:#e5eeea; color:#315d59; }
    mat-progress-bar { display:block; height:9px; border-radius:9px; margin:0 2px 22px; overflow:hidden; }
    .list { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr)); gap:17px; }
    .card { position:relative; display:flex; flex-direction:column; min-height:205px; padding:21px; border-radius:19px; background:var(--ff-surface); border:1px solid var(--ff-border); box-shadow:var(--ff-shadow-card); color:inherit; text-decoration:none; transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease; -webkit-tap-highlight-color:transparent; }
    .card:hover { transform:translateY(-3px); box-shadow:0 14px 30px rgba(32,44,50,.09); border-color:#b9cec6; }
    .card:active { transform:scale(.99); }
    .card--next { border:1px solid #8eb4a7; background:linear-gradient(145deg,#fffefa 0%,#f1f7f2 100%); }
    .card--done { opacity:.72; }
    .next-label { position:absolute; top:0; left:0; display:inline-flex; align-items:center; gap:5px; padding:6px 12px; border-radius:18px 0 12px 0; background:#347a6b; color:#fff; font-size:11px; font-weight:750; text-transform:uppercase; letter-spacing:.06em; }
    .next-label mat-icon { font-size:15px; width:15px; height:15px; }
    .card--next { padding-top:39px; }
    .card__top { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; }
    .time { font-size:17px; font-weight:760; font-variant-numeric:tabular-nums; color:#314b54; }
    h3 { font-size:19px; font-weight:740; letter-spacing:-.025em; margin:15px 0 8px; color:#263b43; }
    .site { display:flex; gap:10px; margin:0; color:var(--ff-text-muted); font-size:14px; line-height:1.5; }
    .site mat-icon { flex:0 0 auto; color:#398276; }
    .site strong { color:#344d54; font-weight:700; }
    .card__bottom { display:flex; align-items:center; justify-content:space-between; margin-top:auto; padding-top:18px; min-height:34px; }
    .open { display:inline-flex; align-items:center; margin-left:auto; color:#347a6b; font-weight:700; }
    @media(max-width:640px) { .hello { padding:18px; border-radius:16px; } .list { grid-template-columns:1fr; gap:12px; } .card { min-height:190px; padding:18px; border-radius:16px; } .time { font-size:16px; } h3 { font-size:18px; } }
  `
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
