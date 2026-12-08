import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AppTitleStrategy } from '../../core/app-title.strategy';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { Outbox } from '../../core/offline/outbox.service';
import { LocationTracker } from '../../core/tracking/location-tracker.service';
import { SyncSheet } from './sync-sheet';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Layout for field staff on a phone: a compact top bar (page title, date, duty switch – M09) and a single
 * column of content. Designed at 375px width, everything reachable with one thumb: on the Today screen
 * a bottom navigation bar holds Today, Sync (outbox, M11) and Account. Job screens have their own sticky
 * action bar, so there the sync badge and account menu stay in the top bar instead.
 */
@Component({
  selector: 'app-field-shell',
  imports: [RouterOutlet, RouterLink, DatePipe, MatButtonModule, MatIconModule, MatMenuModule, MatDividerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="bar">
      <div class="bar__text">
        <span class="bar__title">{{ pageTitle() || 'FieldForce' }}</span>
        <span class="bar__date">{{ today | date: 'EEE d MMM' }}</span>
      </div>
      @if (!showNav() && (!outbox.online() || outbox.items().length)) {
        <button class="sync" type="button" (click)="openSync()" [class.sync--warn]="outbox.rejected().length"
                [attr.aria-label]="syncLabel()">
          <mat-icon>{{ syncIcon() }}</mat-icon>
          @if (outbox.items().length) { <span class="sync__count">{{ outbox.items().length }}</span> }
        </button>
      }
      <button class="duty" type="button" role="switch" [attr.aria-checked]="tracker.isOnDuty()" [disabled]="tracker.busy() || !tracker.duty()"
              (click)="tracker.setOnDuty(!tracker.isOnDuty())" [class.duty--on]="tracker.isOnDuty()"
              [attr.aria-label]="tracker.isOnDuty() ? 'On duty – tap to go off duty' : 'Off duty – tap to go on duty'">
        <span class="duty__knob"></span>{{ tracker.isOnDuty() ? 'On duty' : 'Off duty' }}
      </button>
      @if (!showNav()) {
        <button mat-icon-button class="avatar-btn" [matMenuTriggerFor]="menu" aria-label="Account menu">
          <span class="avatar">{{ initials() }}</span>
        </button>
      }
    </header>

    @if (tracker.isOnDuty()) {
      <div class="share" [class.share--warn]="tracker.sharing() === 'denied' || tracker.sharing() === 'unavailable'" role="status">
        @switch (tracker.sharing()) {
          @case ('denied') { <mat-icon>location_disabled</mat-icon> Location is blocked. Allow it for this site in your browser settings. }
          @case ('unavailable') { <mat-icon>location_off</mat-icon> Can't get your location. Check that GPS is on. }
          @case ('starting') { <mat-icon>my_location</mat-icon> Finding your location… }
          @default { <mat-icon>share_location</mat-icon> Sharing your location with the office }
        }
      </div>
    }

    <main class="content" [class.content--nav]="showNav()">
      <router-outlet />
    </main>

    <!-- bottom navigation on the Today screen (thumb zone); job screens keep their own sticky action bar -->
    @if (showNav()) {
      <nav class="bnav" aria-label="Field navigation">
        <a class="bnav__item bnav__item--on" routerLink="/field/today" aria-current="page">
          <mat-icon>today</mat-icon><span>Today</span>
        </a>
        <button type="button" class="bnav__item" [class.bnav__item--warn]="outbox.rejected().length" (click)="openSync()" [attr.aria-label]="syncLabel()">
          <mat-icon>{{ syncIcon() }}</mat-icon><span>Sync</span>
          @if (outbox.items().length) { <span class="bnav__badge">{{ outbox.items().length }}</span> }
        </button>
        <button type="button" class="bnav__item" [matMenuTriggerFor]="menu" aria-label="Account menu">
          <mat-icon>account_circle</mat-icon><span>Account</span>
        </button>
      </nav>
    }

    <mat-menu #menu="matMenu" xPosition="before">
      <div class="menu-head">
        <strong>{{ auth.user()?.fullName }}</strong>
        <span>{{ auth.user()?.email }}</span>
      </div>
      <mat-divider />
      <button mat-menu-item (click)="auth.logout()"><mat-icon>logout</mat-icon> Sign out</button>
    </mat-menu>
  `,
  styles: `
    :host { display: block; min-height: 100dvh; background: var(--ff-bg); }
    .bar {
      position: sticky; top: 0; z-index: 5;
      display: flex; align-items: center; justify-content: space-between;
      height: 64px; padding: 0 var(--ff-space-2) 0 var(--ff-space-4);
      background: color-mix(in srgb, var(--ff-bg) 94%, transparent); backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--ff-border); color: var(--ff-text);
      padding-top: env(safe-area-inset-top);
    }
    .bar__text { display: flex; flex-direction: column; line-height: 1.15; }
    .bar__title { font-weight: 600; font-size: 17px; }
    .bar__date { font-size: 13px; color: var(--ff-text-muted); }
    .duty { display: inline-flex; align-items: center; gap: 8px; margin-left: auto; margin-right: 4px; height: 38px; padding: 0 14px 0 6px;
            border: 1px solid var(--ff-border-strong); border-radius: 999px; background: var(--ff-surface); color: var(--ff-text);
            font: 600 14px var(--ff-font); cursor: pointer; transition: background .2s, border-color .2s, color .2s; }
    .duty:disabled { opacity: .6; }
    .duty__knob { width: 26px; height: 26px; border-radius: 50%; background: var(--ff-bg-2); box-shadow: inset 0 0 0 1px var(--ff-border-strong); transition: background .2s; }
    .duty--on { background: var(--ff-primary); border-color: var(--ff-primary); color: #fff; }
    .duty--on .duty__knob { background: #fff; box-shadow: none; }
    .share { display: flex; align-items: center; gap: 8px; padding: 10px 16px; background: var(--ff-primary-soft); color: var(--ff-primary-ink);
             border-bottom: 1px solid color-mix(in srgb, var(--ff-accent) 50%, transparent); font-size: 14px; font-weight: 500; }
    .share mat-icon { font-size: 18px; width: 18px; height: 18px; flex: 0 0 auto; }
    .share--warn { background: var(--ff-caution-soft); color: var(--ff-caution); border-bottom-color: color-mix(in srgb, var(--ff-status-started) 40%, transparent); }
    .sync { position: relative; display: grid; place-items: center; width: 40px; height: 40px; margin-left: auto; border: 1px solid var(--ff-border); border-radius: 50%;
            background: var(--ff-surface); color: var(--ff-text); cursor: pointer; }
    .sync--warn { background: var(--ff-danger-soft); border-color: var(--ff-status-failed-line); color: var(--ff-warn); }
    .sync__count { position: absolute; top: -3px; right: -3px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
                   background: var(--ff-primary); color: #fff; font: 700 11px/18px var(--ff-font); text-align: center; }
    .sync + .duty { margin-left: 8px; }
    .avatar-btn { width: 48px; height: 48px; padding: 0; display: grid; place-items: center; }
    .avatar {
      display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%;
      background: var(--ff-primary-soft); color: var(--ff-primary-ink); font-size: 13px; font-weight: 600;
    }
    .menu-head { display: flex; flex-direction: column; gap: 2px; padding: var(--ff-space-3) var(--ff-space-4); font-size: 14px; }
    .menu-head span { color: var(--ff-text-muted); }
    .content {
      max-width: 640px; margin: 0 auto;
      padding: var(--ff-space-4) var(--ff-space-4) calc(96px + env(safe-area-inset-bottom)); /* room for sticky action bars */
    }
    .content--nav { padding-bottom: calc(88px + env(safe-area-inset-bottom)); }
    .bnav {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 5;
      display: grid; grid-template-columns: repeat(3, 1fr);
      height: calc(64px + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom);
      background: var(--ff-surface); border-top: 1px solid var(--ff-border);
    }
    .bnav__item {
      position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
      border: 0; background: transparent; color: var(--ff-text-muted); font: 600 12px var(--ff-font);
      text-decoration: none; cursor: pointer; -webkit-tap-highlight-color: transparent;
    }
    .bnav__item mat-icon { width: 56px; height: 30px; padding: 3px 0; font-size: 24px; text-align: center; border-radius: 999px; }
    .bnav__item--on { color: var(--ff-primary-ink); }
    .bnav__item--on mat-icon { background: var(--ff-primary-soft); color: var(--ff-primary); }
    .bnav__item--warn mat-icon { color: var(--ff-warn); }
    .bnav__item:focus-visible { outline: 2px solid var(--ff-primary); outline-offset: -4px; border-radius: 12px; }
    .bnav__badge { position: absolute; top: 6px; left: calc(50% + 10px); min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
                   background: var(--ff-primary); color: #fff; font: 700 11px/18px var(--ff-font); text-align: center; }
  `,
})
export class FieldShell implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly tracker = inject(LocationTracker);
  protected readonly outbox = inject(Outbox);
  private readonly sheet = inject(MatBottomSheet);
  private readonly router = inject(Router);
  protected readonly pageTitle = inject(AppTitleStrategy).pageTitle;

  /** True on /field/today: the only field screen without its own bottom action bar. */
  protected readonly showNav = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => isToday(e.urlAfterRedirects)),
    ),
    { initialValue: isToday(this.router.url) },
  );

  protected readonly syncIcon = computed(() =>
    !this.outbox.online() ? 'cloud_off' : this.outbox.rejected().length ? 'error' : this.outbox.syncing() ? 'sync' : this.outbox.items().length ? 'cloud_upload' : 'cloud_done');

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

function isToday(url: string): boolean {
  return url.split(/[?#]/)[0] === '/field/today' || url.split(/[?#]/)[0] === '/field';
}
