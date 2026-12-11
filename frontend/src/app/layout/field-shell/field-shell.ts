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
          <span class="bar__title">WorkSync</span>
          <span class="bar__tagline">Manage Teams. Simplify Work.</span>
          <span class="bar__role">Field Staff</span>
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

    <main class="content">
      <router-outlet />
    </main>
  `,
  styles: `
    :host { display:block; min-height:100dvh; background:radial-gradient(circle at 12% 0%,#e8efeb 0,transparent 34%),var(--ff-bg); }
    .bar {
      position: sticky; top: 0; z-index: 5;
      display: flex; align-items: center; justify-content: space-between;
      height: 70px; padding: 0 max(22px, calc((100vw - 1240px) / 2));
      background: linear-gradient(110deg,#263f4b,#365966); color: #fff; box-shadow: 0 5px 20px rgba(31,55,64,.16);
      padding-top: env(safe-area-inset-top);
    }
    .bar__left { display: flex; align-items: center; gap: var(--ff-space-3); }
    .bar__mark { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 13px; background: rgba(255,255,255,.15); border:1px solid rgba(255,255,255,.16); }
    .bar__mark mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .bar__text { display: flex; flex-direction: column; line-height: 1.15; }
    .bar__title { font-weight: 750; font-size: 17px; letter-spacing:-.02em; }
    .bar__role { display:inline-flex; align-self:flex-start; margin-top:4px; padding:3px 9px; border-radius:999px; background:#fff; color:#285b57; font-size:10px; line-height:1.2; font-weight:800; letter-spacing:.07em; text-transform:uppercase; }
    .duty { display: inline-flex; align-items: center; gap: 8px; margin-left: auto; margin-right: 4px; height: 36px; padding: 0 12px 0 6px;
            border: 0; border-radius: 18px; background: rgba(255,255,255,.18); color: #fff; font: 600 14px var(--ff-font); cursor: pointer; }
    .duty:disabled { opacity: .6; }
    .duty__knob { width: 24px; height: 24px; border-radius: 50%; background: #c7cbe8; box-shadow: inset 0 0 0 2px rgba(0,0,0,.08); transition: background .2s; }
    .duty--on { background: #e8f5e9; color: #1b5e20; }
    .duty--on .duty__knob { background: var(--ff-success); }
    .share { display: flex; align-items: center; gap: 8px; padding: 10px max(22px, calc((100vw - 1240px) / 2)); background: #e8f3ed; color: #1b5e20; font-size: 14px; font-weight: 500; }
    .share mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .share--warn { background: #fff3e0; color: #8a5300; }
    .sync { position: relative; display: grid; place-items: center; width: 40px; height: 40px; margin-left: auto; border: 0; border-radius: 50%;
            background: rgba(255,255,255,.18); color: #fff; cursor: pointer; }
    .sync--warn { background: #ffcdd2; color: #b71c1c; }
    .sync__count { position: absolute; top: -2px; right: -2px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
                   background: #ffb300; color: #1f2937; font: 700 11px/18px var(--ff-font); text-align: center; }
    .sync + .duty { margin-left: 8px; }
    .avatar-btn { width: 48px; height: 48px; padding: 0; display: grid; place-items: center; }
    .avatar {
      display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%;
      background: #fff; color: var(--ff-primary); font-size: 13px; font-weight: 700;
    }
    .menu-head { display: flex; flex-direction: column; padding: var(--ff-space-3) var(--ff-space-4); font-size: 14px; }
    .content {
      max-width: 1240px; width:100%; margin:0 auto;
      padding: 30px 24px calc(96px + env(safe-area-inset-bottom)); /* room for sticky action bars */
    }
    @media (max-width: 640px) { .bar { height:62px; padding-left:14px; padding-right:10px; } .content { padding:20px 14px calc(92px + env(safe-area-inset-bottom)); } .share { padding:9px 14px; } }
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
