import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, numberAttribute, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { filter } from 'rxjs/operators';
import { problemMessage } from '../../../core/api/problem';
import { Customer, Site } from '../../../core/models/customer';
import { NotificationService } from '../../../core/ui/notification.service';
import { RecordActions } from '../../../core/ui/record-actions.service';
import { MapSite, SitesMap } from '../../../shared/map/sites-map';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { SiteFormData, SiteFormDialog } from '../sites/site-form.dialog';
import { CustomerFormDialog } from './customer-form.dialog';
import { CustomersApi, SitesApi } from './customers.api';

/** One customer: contact card, map of their sites and the site list. */
@Component({
  selector: 'app-customer-detail-page',
  imports: [StateView, SitesMap, RouterLink, MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a mat-button routerLink="/office/customers" class="back"><mat-icon>arrow_back</mat-icon> All customers</a>

    <app-state-view [state]="state()" [error]="error()" (retry)="load()" loadingText="Loading customer…" errorTitle="Could not load this customer">
      @if (customer(); as c) {
        <div class="head">
          <div>
            <h2>{{ c.name }}
              <span class="ff-pill" [class.ff-pill--success]="c.isActive" [class.ff-pill--muted]="!c.isActive">{{ c.isActive ? 'Active' : 'Inactive' }}</span>
            </h2>
            <p class="ff-muted">{{ sites().length }} site{{ sites().length === 1 ? '' : 's' }}</p>
          </div>
          <div class="head__actions">
            <button mat-stroked-button (click)="editCustomer(c)"><mat-icon>edit</mat-icon> Edit</button>
            <button mat-flat-button (click)="openSite(null)" [disabled]="!c.isActive"
                    [matTooltip]="c.isActive ? '' : 'Reactivate the customer to add sites'"><mat-icon>add_location_alt</mat-icon> Add site</button>
          </div>
        </div>

        <div class="layout">
          <aside class="ff-card contact">
            <h3>Main contact</h3>
            <dl>
              <dt>Name</dt><dd>{{ c.contactName || '—' }}</dd>
              <dt>Phone</dt><dd>@if (c.contactPhone) { <a [href]="'tel:' + c.contactPhone">{{ c.contactPhone }}</a> } @else { — }</dd>
              <dt>Email</dt><dd>@if (c.contactEmail) { <a [href]="'mailto:' + c.contactEmail">{{ c.contactEmail }}</a> } @else { — }</dd>
            </dl>
            @if (c.notes) { <h3>Notes</h3><p class="notes">{{ c.notes }}</p> }
          </aside>

          <section class="ff-card sites">
            @if (sites().length === 0) {
              <div class="empty">
                <mat-icon>location_off</mat-icon>
                <h3>No sites yet</h3>
                <p class="ff-muted">Add the places where this customer needs work done.</p>
                @if (c.isActive) { <button mat-stroked-button (click)="openSite(null)">Add site</button> }
              </div>
            } @else {
              <app-sites-map [sites]="mapSites()" height="280px" (siteClick)="highlight.set($event)" />
              <ul class="site-list">
                @for (s of sites(); track s.id) {
                  <li [class.hl]="highlight() === s.id" [class.inactive]="!s.isActive">
                    <mat-icon class="pin">place</mat-icon>
                    <div class="site-text">
                      <strong>{{ s.name }}</strong> @if (!s.isActive) { <span class="ff-pill ff-pill--muted">Inactive</span> }
                      <span class="ff-muted">{{ s.addressLine }}, {{ s.city }}</span>
                      @if (s.accessNotes) { <span class="access"><mat-icon>info</mat-icon>{{ s.accessNotes }}</span> }
                    </div>
                    <button mat-icon-button (click)="openSite(s)" matTooltip="Edit site" [attr.aria-label]="'Edit ' + s.name"><mat-icon>edit</mat-icon></button>
                    <button mat-icon-button [matMenuTriggerFor]="m" [attr.aria-label]="'More actions for ' + s.name"><mat-icon>more_vert</mat-icon></button>
                    <mat-menu #m="matMenu" xPosition="before">
                      @if (s.isActive) { <button mat-menu-item class="danger-item" (click)="deactivateSite(s)"><mat-icon>block</mat-icon> Deactivate</button> }
                      @else { <button mat-menu-item (click)="reactivateSite(s)"><mat-icon>check_circle</mat-icon> Reactivate</button> }
                      <button mat-menu-item class="danger-item" (click)="deleteSite(s)"><mat-icon>delete</mat-icon> Delete</button>
                    </mat-menu>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
      }
    </app-state-view>
  `,
  styles: `
    .back { margin: 0 0 var(--ff-space-3) calc(-1 * var(--ff-space-3)); }
    .head { display: flex; justify-content: space-between; align-items: flex-end; gap: var(--ff-space-4); flex-wrap: wrap; margin-bottom: var(--ff-space-5); }
    .head h2 { font-size: 24px; font-weight: 600; letter-spacing: -0.01em; display: flex; align-items: center; gap: var(--ff-space-3); flex-wrap: wrap; }
    .head p { margin: var(--ff-space-1) 0 0; }
    .head__actions { display: flex; gap: var(--ff-space-2); }
    .layout { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: var(--ff-space-5); align-items: start; }
    @media (max-width: 959.98px) { .layout { grid-template-columns: 1fr; } }
    h3 { font-size: 14px; font-weight: 600; color: var(--ff-text-muted); text-transform: uppercase; letter-spacing: .03em; margin-bottom: var(--ff-space-2); }
    dl { display: grid; grid-template-columns: auto 1fr; gap: var(--ff-space-2) var(--ff-space-4); margin: 0 0 var(--ff-space-4); }
    dt { color: var(--ff-text-muted); } dd { margin: 0; word-break: break-word; }
    .notes { margin: 0; white-space: pre-line; }
    .site-list { list-style: none; margin: var(--ff-space-4) 0 0; padding: 0; display: grid; gap: var(--ff-space-1); }
    .site-list li { display: flex; align-items: center; gap: var(--ff-space-3); padding: var(--ff-space-2) var(--ff-space-3); border-radius: var(--ff-radius-control); }
    .site-list li.hl { background: var(--ff-primary-soft); }
    .site-list li.inactive { opacity: .6; }
    .pin { color: var(--ff-primary); }
    .site-text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .access { display: flex; align-items: center; gap: 4px; font-size: 13px; color: var(--ff-caution); }
    .access mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .empty { display: grid; justify-items: center; text-align: center; gap: var(--ff-space-2); padding: var(--ff-space-6); }
    .empty mat-icon { font-size: 44px; width: 44px; height: 44px; color: var(--ff-text-muted); }
    .empty p { margin: 0; }
    .danger-item, .danger-item mat-icon { color: var(--ff-warn); }
  `,
})
export class CustomerDetailPage implements OnInit {
  /** Route parameter :id (bound by withComponentInputBinding). */
  readonly id = input.required({ transform: numberAttribute });

  private readonly customersApi = inject(CustomersApi);
  private readonly sitesApi = inject(SitesApi);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly actions = inject(RecordActions);

  protected readonly state = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly customer = signal<Customer | null>(null);
  protected readonly sites = signal<Site[]>([]);
  protected readonly highlight = signal<number | null>(null);

  protected readonly mapSites = computed<MapSite[]>(() =>
    this.sites().map((s) => ({ id: s.id, lat: s.latitude, lng: s.longitude, title: s.name, subtitle: s.addressLine, inactive: !s.isActive })),
  );

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.state.set('loading');
    forkJoin({ customer: this.customersApi.get(this.id()), sites: this.customersApi.sites(this.id()) }).subscribe({
      next: ({ customer, sites }) => { this.customer.set(customer); this.sites.set(sites.items); this.state.set('ready'); },
      error: (e) => { this.error.set(problemMessage(e)); this.state.set('error'); },
    });
  }

  protected editCustomer(c: Customer): void {
    this.dialog.open(CustomerFormDialog, { data: c, width: '560px', maxWidth: '96vw' }).afterClosed()
      .pipe(filter(Boolean))
      .subscribe(() => { this.notify.success('Customer updated.'); this.load(); });
  }

  protected openSite(site: Site | null): void {
    this.dialog
      .open<SiteFormDialog, SiteFormData, Site>(SiteFormDialog, { data: { site, customerId: this.id() }, width: '960px', maxWidth: '96vw' })
      .afterClosed()
      .pipe(filter((s): s is Site => !!s))
      .subscribe((s) => { this.notify.success(site ? `${s.name} was updated.` : `${s.name} was added.`); this.load(); });
  }

  protected deactivateSite(s: Site): void {
    this.actions.deactivate(s.name, 'No new jobs can be scheduled at this site. Existing jobs and history are kept.',
      () => this.sitesApi.setActive(s.id, false), () => this.load());
  }

  protected reactivateSite(s: Site): void {
    this.actions.reactivate(s.name, () => this.sitesApi.setActive(s.id, true), () => this.load());
  }

  protected deleteSite(s: Site): void {
    this.actions.delete(s.name, () => this.sitesApi.delete(s.id), () => this.load());
  }
}
