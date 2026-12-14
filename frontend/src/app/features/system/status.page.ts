import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HealthApi } from '../../core/api/health.api';
import { problemMessage } from '../../core/api/problem';
import { HealthResponse } from '../../core/models/health';
import { LoadState, StateView } from '../../shared/ui/state-view/state-view';

/**
 * M00 start page: proves the whole stack is connected (Angular → nginx/proxy → API → MySQL).
 * Public page at /status (also linked from the login screen).
 */
@Component({
  selector: 'app-status-page',
  imports: [DatePipe, MatButtonModule, MatIconModule, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="home">
      <section class="hero">
        <div class="brand">
          <span class="brand__mark"><mat-icon>route</mat-icon></span>
          <span class="brand__name">FieldForce</span>
        </div>
        <h1>Plan the day. Track the field. Finish the job.</h1>
        <p class="ff-muted">Scheduling and live tracking for field teams – office planners and staff on the move.</p>
      </section>

      <section class="ff-card status" aria-labelledby="status-title">
        <header class="status__header">
          <h2 id="status-title">System status</h2>
          <button mat-stroked-button (click)="load()" [disabled]="state() === 'loading'">
            <mat-icon>refresh</mat-icon> Check again
          </button>
        </header>

        <app-state-view [state]="state()" [error]="error()" errorTitle="API not reachable"
                        loadingText="Checking the API…" (retry)="load()">
          @if (health(); as h) {
            <ul class="checks">
              <li><mat-icon class="ok">check_circle</mat-icon> Web app <span class="ff-muted">running</span></li>
              <li>
                <mat-icon [class.ok]="h.status === 'Healthy'" [class.bad]="h.status !== 'Healthy'">
                  {{ h.status === 'Healthy' ? 'check_circle' : 'error' }}
                </mat-icon>
                API <span class="ff-muted">v{{ h.version }}</span>
              </li>
              <li>
                <mat-icon [class.ok]="h.database === 'Up'" [class.bad]="h.database !== 'Up'">
                  {{ h.database === 'Up' ? 'check_circle' : 'error' }}
                </mat-icon>
                MySQL database <span class="ff-muted">{{ h.database === 'Up' ? 'connected' : 'not reachable' }}</span>
              </li>
            </ul>
            <p class="ff-muted small">Server time {{ h.serverTimeUtc | date: 'medium' : 'UTC' }} UTC ·
              <a href="/swagger" target="_blank" rel="noopener">API documentation</a></p>
          }
        </app-state-view>
      </section>
    </main>
  `,
  styles: `
    .home { max-width: 720px; margin: 0 auto; padding: var(--ff-space-6) var(--ff-space-4); display: grid; gap: var(--ff-space-5); }
    .brand { display: flex; align-items: center; gap: var(--ff-space-3); margin-bottom: var(--ff-space-5); }
    .brand__mark { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px;
      background: var(--ff-gradient-brand); color: #fff; box-shadow: var(--ff-shadow-brand); }
    .brand__name { font-family: var(--ff-font-display); font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
    h1 { font-size: clamp(26px, 5vw, 36px); font-weight: 800; letter-spacing: -0.02em; margin-bottom: var(--ff-space-2); }
    .status__header { display: flex; align-items: center; justify-content: space-between; gap: var(--ff-space-3); }
    .status__header h2 { font-size: 18px; font-weight: 600; }
    .checks { list-style: none; padding: 0; margin: var(--ff-space-4) 0; display: grid; gap: var(--ff-space-3); }
    .checks li { display: flex; align-items: center; gap: var(--ff-space-2); font-weight: 500; }
    .ok { color: var(--ff-success); }
    .bad { color: var(--ff-warn); }
    .small { font-size: 14px; margin: 0; }
  `,
})
export class StatusPage implements OnInit {
  private readonly api = inject(HealthApi);

  protected readonly state = signal<LoadState>('loading');
  protected readonly health = signal<HealthResponse | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.state.set('loading');
    this.api.get().subscribe({
      next: (h) => {
        this.health.set(h);
        this.state.set('ready');
      },
      error: (e) => {
        // 503 still carries a HealthResponse body: show it instead of a generic error
        if (e?.status === 503 && e.error?.status) {
          this.health.set(e.error as HealthResponse);
          this.state.set('ready');
          return;
        }
        this.error.set(problemMessage(e));
        this.state.set('error');
      },
    });
  }
}
