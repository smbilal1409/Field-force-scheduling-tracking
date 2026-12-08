import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterOutlet } from '@angular/router';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { Outbox } from '../../core/offline/outbox.service';
import { LocationTracker } from '../../core/tracking/location-tracker.service';
import { SyncSheet } from './sync-sheet';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Layout for field staff on a phone: a compact top bar and a single column of content.
 * Designed at 375px width, everything reachable with one thumb. The duty switch lives in the bar (M09);
 * the sync badge (cloud icon) appears when offline
 * or when changes are waiting in the outbox (M11).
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
      @if (!outbox.online() || outbox.items().length) {
        <button class="sync" type="button" (click)="openSync()" [class.sync--warn]="outbox.rejected().length"
                [attr.aria-label]="syncLabel()">
          <mat-icon>{{ !outbox.online() ? 'cloud_off' : outbox.rejected().length ? 'error' : outbox.syncing() ? 'sync' : 'cloud_upload' }}</mat-icon>
          @if (outbox.items().length) { <span class="sync__count">{{ outbox.items().length }}</span> }
        </button>
      }
      <button class="duty" type="button" role="switch" [attr.aria-checked]="tracker.isOnDuty()" [disabled]="tracker.busy() || !tracker.duty()"
              (click)="tracker.setOnDuty(!tracker.isOnDuty())" [class.duty--on]="tracker.isOnDuty()"
              [attr.aria-label]="tracker.isOnDuty() ? 'On duty – tap to go off duty' : 'Off duty – tap to go on duty'">
        <span class="duty__knob"></span>{{ tracker.isOnDuty() ? 'On duty' : 'Off duty' }}
      </button>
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

    @if (tracker.isOnDuty()) {
      <div class="share" [class.share--warn]="tracker.sharing() === 'denied' || tracker.sharing() === 'unavailable'" role="status">
        @switch (tracker.sharing()) {
          @case ('denied') { <mat-icon>location_disabled</mat-icon> Location is blocked. Allow it for this site in your browser settings. }
          @case ('unavailable') { <mat-icon>location_off</mat-icon> Can't get your location. Check that GPS is on. }
          @case ('starting') { <mat-icon>my_location</mat-icon> Finding your location… }
          @default { <mat-icon>share_location</mat-icon> Sharing your location with the office while on duty }
        }
      </div>
    }

    <main class="content ff-route-enter">
      <router-outlet />
    </main>
  `,
  styles: `
    :host { display: block; min-height: 100dvh; background: var(--ff-bg); }
    .bar {
      position: sticky; top: 0; z-index: 5;
      display: flex; align-items: center; justify-content: space-between;
      height: 64px; padding: 0 var(--ff-space-2) 0 var(--ff-space-4);
      color: #fff;
      background:
        radial-gradient(80% 140% at 100% 0%, rgba(45, 212, 191, .28), transparent 60%),
        linear-gradient(135deg, #312e81 0%, #4338ca 60%, #4f46e5 100%);
      box-shadow: 0 8px 24px -12px rgba(49, 46, 129, .55);
      padding-top: env(safe-area-inset-top);
    }
    .bar__left { display: flex; align-items: center; gap: var(--ff-space-3); }
    .bar__mark { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 11px; background: rgba(255,255,255,.16); box-shadow: inset 0 0 0 1px rgba(255,255,255,.22); }
    .bar__mark mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .bar__text { display: flex; flex-direction: column; line-height: 1.15; }
    .bar__title { font-family: var(--ff-font-display); font-weight: 800; font-size: 16px; letter-spacing: -0.01em; }
    .bar__date { font-size: 13px; opacity: .85; }
    .duty { display: inline-flex; align-items: center; gap: 8px; margin-left: auto; margin-right: 4px; height: 36px; padding: 0 12px 0 6px;
            border: 0; border-radius: 18px; background: rgba(255,255,255,.14); box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); color: #fff; font: 600 14px var(--ff-font); cursor: pointer;
            transition: background-color var(--ff-dur) var(--ff-ease), color var(--ff-dur) var(--ff-ease), transform var(--ff-dur-fast) var(--ff-ease); }
    .duty:active { transform: scale(.97); }
    .duty:disabled { opacity: .6; }
    .duty__knob { width: 24px; height: 24px; border-radius: 50%; background: #c7cbe8; box-shadow: inset 0 0 0 2px rgba(0,0,0,.08); transition: background var(--ff-dur) var(--ff-ease), transform var(--ff-dur) var(--ff-ease); }
    .duty--on { background: #dcfce7; color: #14532d; box-shadow: 0 4px 14px -4px rgba(22, 163, 74, .6); }
    .duty--on .duty__knob { background: var(--ff-success); }
    .share { display: flex; align-items: center; gap: 8px; padding: 10px 16px; background: linear-gradient(90deg, #dcfce7, #f0fdf4); color: #14532d; font-size: 14px; font-weight: 500;
            border-bottom: 1px solid rgba(22, 163, 74, .18); animation: ff-fade-in var(--ff-dur) var(--ff-ease) both; }
    .share mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .share--warn { background: linear-gradient(90deg, #fef3c7, #fffbeb); color: #854d0e; border-bottom-color: rgba(180, 83, 9, .2); }
    .sync { position: relative; display: grid; place-items: center; width: 40px; height: 40px; margin-left: auto; border: 0; border-radius: 50%;
            background: rgba(255,255,255,.18); color: #fff; cursor: pointer; }
    .sync--warn { background: #ffcdd2; color: #b71c1c; }
    .sync__count { position: absolute; top: -2px; right: -2px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
                   background: #ffb300; color: #1f2937; font: 700 11px/18px var(--ff-font); text-align: center; }
    .sync + .duty { margin-left: 8px; }
    .avatar-btn { width: 48px; height: 48px; padding: 0; display: grid; place-items: center; }
    .avatar {
      display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%;
      background: #fff; color: var(--ff-primary-strong); font-size: 13px; font-weight: 700;
      box-shadow: 0 0 0 2px rgba(255,255,255,.35);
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
  protected readonly tracker = inject(LocationTracker);
  protected readonly outbox = inject(Outbox);
  private readonly sheet = inject(MatBottomSheet);

  protected readonly syncLabel = computed(() => {
    const n = this.outbox.items().length;
    if (!this.outbox.online()) return n ? `Offline – ${n} change(s) saved on this phone` : 'Offline';
    if (this.outbox.rejected().length) return `${this.outbox.rejected().length} change(s) refused by the server – tap to review`;
    return `${n} change(s) waiting to be sent`;
  });
  protected readonly today = new Date();

  protected readonly initials = computed(() =>
    (this.auth.user()?.fullName ?? '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join(''),
  );

  protected openSync(): void {
    this.sheet.open(SyncSheet);
  }

  ngOnInit(): void {
    this.auth.refreshProfile().subscribe({ error: () => undefined });
    void this.tracker.refresh(); // resume location sharing if still on duty
    this.outbox.start();         // load anything saved offline and send it when possible
  }
}
