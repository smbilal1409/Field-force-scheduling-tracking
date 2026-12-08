import { DatePipe } from '@angular/common';
import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { AppTitleStrategy } from '../../core/app-title.strategy';
import { AuthService } from '../../core/auth/auth.service';
import { ROLE_LABELS, UserRole } from '../../core/models/user';

interface NavItem {
  label: string;
  icon: string;
  path: string;
  group: string;      // caption shown above the first item of each group
  roles?: UserRole[]; // omitted = every office role
}

const RAIL_KEY = 'ff.office.navRail';

/**
 * Layout for planners and administrators: side navigation (collapsible to an icon rail, with the account
 * menu at its foot) + slim top bar (breadcrumb, page title, today's date) + page content.
 */
@Component({
  selector: 'app-office-shell',
  imports: [
    DatePipe, RouterOutlet, RouterLink, RouterLinkActive,
    MatSidenavModule, MatToolbarModule, MatListModule, MatIconModule, MatButtonModule, MatMenuModule,
    MatDividerModule, MatTooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './office-shell.html',
  styleUrl: './office-shell.scss',
})
export class OfficeShell implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly pageTitle = inject(AppTitleStrategy).pageTitle;
  private readonly sidenav = viewChild.required(MatSidenav);

  /** Below 1024px the menu slides over the content instead of taking space. */
  protected readonly compact = toSignal(
    inject(BreakpointObserver).observe('(max-width: 1023.98px)').pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  protected readonly today = new Date();

  /** Icon-only sidebar on wide screens; remembered per browser (storage can be blocked, so it is optional). */
  protected readonly railPref = signal(readRail());
  protected readonly rail = computed(() => this.railPref() && !this.compact());

  private readonly allItems: NavItem[] = [
    { label: 'Dashboard', icon: 'space_dashboard', path: '/office/dashboard', group: 'Overview' },
    { label: 'Schedule', icon: 'calendar_month', path: '/office/schedule', group: 'Overview' },
    { label: 'Jobs', icon: 'assignment', path: '/office/jobs', group: 'Overview' },
    { label: 'Live map', icon: 'map', path: '/office/live-map', group: 'Overview' },
    { label: 'Customers', icon: 'business', path: '/office/customers', group: 'Records' },
    { label: 'Sites', icon: 'location_city', path: '/office/sites', group: 'Records' },
    { label: 'Staff', icon: 'groups', path: '/office/staff', group: 'Records' },
  ];

  protected readonly navItems = computed(() =>
    this.allItems.filter((item) => !item.roles || this.auth.hasRole(item.roles)),
  );

  protected readonly roleLabel = computed(() => {
    const role = this.auth.role();
    return role ? ROLE_LABELS[role] : '';
  });

  protected readonly initials = computed(() =>
    (this.auth.user()?.fullName ?? '?')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join(''),
  );

  ngOnInit(): void {
    // Check the stored session is still valid (e.g. account deactivated since last login).
    // A 401 is handled by the interceptor (logout); other errors are ignored here.
    this.auth.refreshProfile().subscribe({ error: () => undefined });
  }

  protected closeIfCompact(): void {
    if (this.compact()) void this.sidenav().close();
  }

  protected toggleRail(): void {
    const next = !this.railPref();
    this.railPref.set(next);
    try { localStorage.setItem(RAIL_KEY, next ? '1' : '0'); } catch { /* storage blocked: keep it for this visit only */ }
  }
}

function readRail(): boolean {
  try { return localStorage.getItem(RAIL_KEY) === '1'; } catch { return false; }
}
