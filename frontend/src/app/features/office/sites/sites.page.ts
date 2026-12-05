import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, filter } from 'rxjs';
import { problemMessage } from '../../../core/api/problem';
import { Site } from '../../../core/models/customer';
import { NotificationService } from '../../../core/ui/notification.service';
import { RecordActions } from '../../../core/ui/record-actions.service';
import { MapSite, SitesMap } from '../../../shared/map/sites-map';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { SitesApi } from '../customers/customers.api';
import { SiteFormData, SiteFormDialog } from './site-form.dialog';

type ActiveFilter = 'active' | 'inactive' | 'all';

/** Every site of every customer: searchable table plus a map of the current page. */
@Component({
  selector: 'app-sites-page',
  imports: [
    PageHeader, StateView, SitesMap, RouterLink, MatTableModule, MatPaginatorModule, MatButtonModule, MatButtonToggleModule,
    MatFormFieldModule, MatInputModule, MatIconModule, MatMenuModule, MatTooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header heading="Sites" subtitle="Where the work happens – pinned on the map for the live view and the field app">
      <button mat-flat-button (click)="openForm(null)"><mat-icon>add_location_alt</mat-icon> Add site</button>
    </app-page-header>

    <section class="ff-card table-card">
      <div class="filters">
        <mat-form-field class="search" subscriptSizing="dynamic">
          <mat-icon matPrefix>search</mat-icon>
          <mat-label>Search site, address, city or customer</mat-label>
          <input matInput [value]="search()" (input)="search$.next($any($event.target).value)" />
        </mat-form-field>
        <mat-button-toggle-group [value]="activeFilter()" (change)="setActive($event.value)" aria-label="Status" hideSingleSelectionIndicator>
          <mat-button-toggle value="active">Active</mat-button-toggle>
          <mat-button-toggle value="inactive">Inactive</mat-button-toggle>
          <mat-button-toggle value="all">All</mat-button-toggle>
        </mat-button-toggle-group>
      </div>

      <app-state-view [state]="state()" [empty]="rows().length === 0" [error]="error()" (retry)="load()"
                      loadingText="Loading sites…" emptyIcon="location_off"
                      [emptyTitle]="hasFilters() ? 'No sites match' : 'No sites yet'"
                      [emptyText]="hasFilters() ? 'Try another search or show all.' : 'Add a customer first, then add its sites.'">
        <button empty-action mat-stroked-button (click)="hasFilters() ? clear() : openForm(null)">{{ hasFilters() ? 'Clear filters' : 'Add site' }}</button>

        <div class="map-wrap"><app-sites-map [sites]="mapSites()" height="300px" (siteClick)="highlight.set($event)" /></div>

        <div class="table-scroll">
          <table mat-table [dataSource]="rows()" class="table">
            <ng-container matColumnDef="name">
              <th mat-header-cell *matHeaderCellDef>Site</th>
              <td mat-cell *matCellDef="let s" [class.inactive]="!s.isActive">
                <div class="site-name">{{ s.name }}</div>
                <div class="sub">{{ s.addressLine }}, {{ s.city }}</div>
              </td>
            </ng-container>
            <ng-container matColumnDef="customer">
              <th mat-header-cell *matHeaderCellDef>Customer</th>
              <td mat-cell *matCellDef="let s"><a [routerLink]="['/office/customers', s.customerId]">{{ s.customerName }}</a></td>
            </ng-container>
            <ng-container matColumnDef="coords">
              <th mat-header-cell *matHeaderCellDef class="hide-sm">Coordinates</th>
              <td mat-cell *matCellDef="let s" class="hide-sm mono">{{ s.latitude.toFixed(4) }}, {{ s.longitude.toFixed(4) }}</td>
            </ng-container>
            <ng-container matColumnDef="status">
              <th mat-header-cell *matHeaderCellDef>Status</th>
              <td mat-cell *matCellDef="let s">
                <span class="ff-pill" [class.ff-pill--success]="s.isActive" [class.ff-pill--muted]="!s.isActive">{{ s.isActive ? 'Active' : 'Inactive' }}</span>
              </td>
            </ng-container>
            <ng-container matColumnDef="actions">
              <th mat-header-cell *matHeaderCellDef><span class="cdk-visually-hidden">Actions</span></th>
              <td mat-cell *matCellDef="let s" class="actions">
                <button mat-icon-button (click)="openForm(s)" matTooltip="Edit" [attr.aria-label]="'Edit ' + s.name"><mat-icon>edit</mat-icon></button>
                <button mat-icon-button [matMenuTriggerFor]="m" [attr.aria-label]="'More actions for ' + s.name"><mat-icon>more_vert</mat-icon></button>
                <mat-menu #m="matMenu" xPosition="before">
                  @if (s.isActive) { <button mat-menu-item class="danger-item" (click)="deactivate(s)"><mat-icon>block</mat-icon> Deactivate</button> }
                  @else { <button mat-menu-item (click)="reactivate(s)"><mat-icon>check_circle</mat-icon> Reactivate</button> }
                  <button mat-menu-item class="danger-item" (click)="remove(s)"><mat-icon>delete</mat-icon> Delete</button>
                </mat-menu>
              </td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="columns"></tr>
            <tr mat-row *matRowDef="let row; columns: columns" [class.hl]="highlight() === row.id"></tr>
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
    .map-wrap { padding: var(--ff-space-4) var(--ff-space-5) 0; }
    .site-name { font-weight: 600; }
    .sub { font-size: 14px; color: var(--ff-text-muted); }
    .mono { font-variant-numeric: tabular-nums; color: var(--ff-text-muted); font-size: 14px; }
    .inactive { opacity: .6; }
    tr.hl { background: var(--ff-primary-soft) !important; }
  `,
})
export class SitesPage implements OnInit {
  private readonly api = inject(SitesApi);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly actions = inject(RecordActions);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly columns = ['name', 'customer', 'coords', 'status', 'actions'];
  protected readonly search = signal('');
  protected readonly activeFilter = signal<ActiveFilter>('active');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(50);
  protected readonly state = signal<LoadState>('loading');
  protected readonly rows = signal<Site[]>([]);
  protected readonly total = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly highlight = signal<number | null>(null);
  protected readonly hasFilters = computed(() => !!this.search() || this.activeFilter() !== 'active');
  protected readonly mapSites = computed<MapSite[]>(() =>
    this.rows().map((s) => ({ id: s.id, lat: s.latitude, lng: s.longitude, title: s.name, subtitle: s.customerName, inactive: !s.isActive })),
  );
  protected readonly search$ = new Subject<string>();

  ngOnInit(): void {
    this.search$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((t) => {
      this.search.set(t);
      this.page.set(1);
      this.load();
    });
    this.load();
  }

  load(): void {
    this.state.set('loading');
    const f = this.activeFilter();
    this.api.list({ search: this.search().trim(), active: f === 'all' ? null : f === 'active', page: this.page(), pageSize: this.pageSize() }).subscribe({
      next: (r) => { this.rows.set(r.items); this.total.set(r.total); this.state.set('ready'); },
      error: (e) => { this.error.set(problemMessage(e)); this.state.set('error'); },
    });
  }

  protected setActive(v: ActiveFilter): void { this.activeFilter.set(v); this.page.set(1); this.load(); }
  protected onPage(e: PageEvent): void { this.page.set(e.pageIndex + 1); this.pageSize.set(e.pageSize); this.load(); }
  protected clear(): void { this.search.set(''); this.activeFilter.set('active'); this.page.set(1); this.load(); }

  protected openForm(site: Site | null): void {
    this.dialog.open<SiteFormDialog, SiteFormData, Site>(SiteFormDialog, { data: { site }, width: '960px', maxWidth: '96vw' }).afterClosed()
      .pipe(filter((s): s is Site => !!s))
      .subscribe((s) => { this.notify.success(site ? `${s.name} was updated.` : `${s.name} was added.`); this.load(); });
  }

  protected deactivate(s: Site): void {
    this.actions.deactivate(s.name, 'No new jobs can be scheduled at this site. Existing jobs and history are kept.',
      () => this.api.setActive(s.id, false), () => this.load());
  }

  protected reactivate(s: Site): void { this.actions.reactivate(s.name, () => this.api.setActive(s.id, true), () => this.load()); }
  protected remove(s: Site): void { this.actions.delete(s.name, () => this.api.delete(s.id), () => this.load()); }
}
