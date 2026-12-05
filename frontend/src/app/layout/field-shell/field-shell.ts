import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Layout for field staff on a phone: a compact top bar and a single column of content.
 * Designed at 375px width, everything reachable with one thumb. Duty toggle and sync badge
 * are added to the bar in M09 / M11.
 */
@Component({
  selector: 'app-field-shell',
  imports: [RouterOutlet, DatePipe, MatButtonModule, MatIconModule, MatMenuModule, MatDividerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="bar">
      <div class="bar__left">
        <span class="bar__mark"><mat-icon>route</mat-icon></span>
        <div class="bar__text">
          <span class="bar__title">FieldForce</span>
          <span class="bar__date">{{ today | date: 'EEE d MMM' }}</span>
        </div>
      </div>
      <button mat-icon-button class="avatar-btn" [matMenuTriggerFor]="menu" aria-label="Account menu">
        <span class="avatar">{{ initials() }}</span>
      </button>
      <mat-menu #menu="matMenu" xPosition="before">
        <div class="menu-head">
          <strong>{{ auth.user()?.fullName }}</strong>
          <span>{{ auth.user()?.email }}</span>
        </div>
        <mat-divider />
        <button mat-menu-item (click)="auth.logout()"><mat-icon>logout</mat-icon> Sign out</button>
      </mat-menu>
    </header>

    <main class="content">
      <router-outlet />
    </main>
  `,
  styles: `
    :host { display: block; min-height: 100dvh; background: var(--ff-bg); }
    .bar {
      position: sticky; top: 0; z-index: 5;
      display: flex; align-items: center; justify-content: space-between;
      height: 60px; padding: 0 var(--ff-space-2) 0 var(--ff-space-4);
      background: var(--ff-primary); color: #fff;
      padding-top: env(safe-area-inset-top);
    }
    .bar__left { display: flex; align-items: center; gap: var(--ff-space-3); }
    .bar__mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; background: rgba(255,255,255,.18); }
    .bar__mark mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .bar__text { display: flex; flex-direction: column; line-height: 1.15; }
    .bar__title { font-weight: 700; font-size: 16px; }
    .bar__date { font-size: 13px; opacity: .85; }
    .avatar-btn { width: 48px; height: 48px; padding: 0; display: grid; place-items: center; }
    .avatar {
      display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%;
      background: #fff; color: var(--ff-primary); font-size: 13px; font-weight: 700;
    }
    .menu-head { display: flex; flex-direction: column; padding: var(--ff-space-3) var(--ff-space-4); font-size: 14px; }
    .content {
      max-width: 640px; margin: 0 auto;
      padding: var(--ff-space-4) var(--ff-space-4) calc(96px + env(safe-area-inset-bottom)); /* room for sticky action bars */
    }
  `,
})
export class FieldShell implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly today = new Date();

  protected readonly initials = computed(() =>
    (this.auth.user()?.fullName ?? '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join(''),
  );

  ngOnInit(): void {
    this.auth.refreshProfile().subscribe({ error: () => undefined });
  }
}
