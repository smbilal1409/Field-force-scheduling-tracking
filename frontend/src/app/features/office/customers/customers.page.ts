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
import { Router, RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, filter } from 'rxjs';
import { problemMessage } from '../../../core/api/problem';
import { Customer } from '../../../core/models/customer';
import { NotificationService } from '../../../core/ui/notification.service';
import { RecordActions } from '../../../core/ui/record-actions.service';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { CustomerFormDialog } from './customer-form.dialog';
import { CustomersApi } from './customers.api';

type ActiveFilter = 'active' | 'inactive' | 'all';

@Component({
  selector: 'app-customers-page',
  imports: [
    PageHeader, StateView, RouterLink, MatTableModule, MatPaginatorModule, MatButtonModule, MatButtonToggleModule,
    MatFormFieldModule, MatInputModule, MatIconModule, MatMenuModule, MatTooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header heading="Customers" subtitle="Companies you do work for, and their contacts">
      <button mat-flat-button (click)="openForm(null)"><mat-icon>add_business</mat-icon> Add customer</button>
    </app-page-header>

    <section class="ff-card table-card">
      <div class="filters">
        <mat-form-field class="search" subscriptSizing="dynamic">
          <mat-icon matPrefix>search</mat-icon>
          <mat-label>Search name or contact</mat-label>
          <input matInput [value]="search()" (input)="search$.next($any($event.target).value)" />
        </mat-form-field>
        <mat-button-toggle-group [value]="activeFilter()" (change)="setActive($event.value)" aria-label="Status" hideSingleSelectionIndicator>
          <mat-button-toggle value="active">Active</mat-button-toggle>
          <mat-button-toggle value="inactive">Inactive</mat-button-toggle>
          <mat-button-toggle value="all">All</mat-button-toggle>
        </mat-button-toggle-group>
      </div>

      <app-state-view [state]="state()" [empty]="rows().length === 0" [error]="error()" (retry)="load()"
                      loadingText="Loading customers…" emptyIcon="business"
                      [emptyTitle]="hasFilters() ? 'No customers match' : 'No customers yet'"
                      [emptyText]="hasFilters() ? 'Try another search or show all.' : 'Add a customer, then add their sites.'">
        <button empty-action mat-stroked-button (click)="hasFilters() ? clear() : openForm(null)">{{ hasFilters() ? 'Clear filters' : 'Add customer' }}</button>
        <div class="table-scroll">
          <table mat-table [dataSource]="rows()" class="table">
            <ng-container matColumnDef="name">
              <th mat-header-cell *matHeaderCellDef>Customer</th>
              <td mat-cell *matCellDef="let c" [class.inactive]="!c.isActive">
                <a class="name" [routerLink]="['/office/customers', c.id]">{{ c.name }}</a>
                @if (c.notes) { <div class="sub ff-muted">{{ c.notes }}</div> }
              </td>
            </ng-container>
            <ng-container matColumnDef="contact">
              <th mat-header-cell *matHeaderCellDef>Contact</th>
              <td mat-cell *matCellDef="let c">
                <div>{{ c.contactName || '—' }}</div>
                <div class="sub">
                  @if (c.contactPhone) { <a [href]="'tel:' + c.contactPhone">{{ c.contactPhone }}</a> }
                  @if (c.contactPhone && c.contactEmail) { · }
                  @if (c.contactEmail) { <a [href]="'mailto:' + c.contactEmail">{{ c.contactEmail }}</a> }
                </div>
              </td>
            </ng-container>
            <ng-container matColumnDef="sites">
              <th mat-header-cell *matHeaderCellDef>Sites</th>
              <td mat-cell *matCellDef="let c"><span class="ff-pill ff-pill--primary">{{ c.siteCount }}</span></td>
            </ng-container>
            <ng-container matColumnDef="status">
              <th mat-header-cell *matHeaderCellDef>Status</th>
              <td mat-cell *matCellDef="let c">
                <span class="ff-pill" [class.ff-pill--success]="c.isActive" [class.ff-pill--muted]="!c.isActive">{{ c.isActive ? 'Active' : 'Inactive' }}</span>
              </td>
            </ng-container>
            <ng-container matColumnDef="actions">
              <th mat-header-cell *matHeaderCellDef><span class="cdk-visually-hidden">Actions</span></th>
              <td mat-cell *matCellDef="let c" class="actions">
                <button mat-icon-button [routerLink]="['/office/customers', c.id]" matTooltip="View sites" [attr.aria-label]="'View ' + c.name"><mat-icon>chevron_right</mat-icon></button>
                <button mat-icon-button (click)="openForm(c)" matTooltip="Edit" [attr.aria-label]="'Edit ' + c.name"><mat-icon>edit</mat-icon></button>
                <button mat-icon-button [matMenuTriggerFor]="menu" matTooltip="More" [attr.aria-label]="'More actions for ' + c.name"><mat-icon>more_vert</mat-icon></button>
                <mat-menu #menu="matMenu" xPosition="before">
                  @if (c.isActive) {
                    <button mat-menu-item class="danger-item" (click)="deactivate(c)"><mat-icon>block</mat-icon> Deactivate</button>
                  } @else {
                    <button mat-menu-item (click)="reactivate(c)"><mat-icon>check_circle</mat-icon> Reactivate</button>
                  }
                  <button mat-menu-item class="danger-item" (click)="remove(c)"><mat-icon>delete</mat-icon> Delete</button>
                </mat-menu>
              </td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="columns"></tr>
            <tr mat-row *matRowDef="let row; columns: columns" class="row" (dblclick)="router.navigate(['/office/customers', row.id])"></tr>
          </table>
        </div>
      </app-state-view>
      @if (state() === 'ready' && total() > 0) {
        <mat-paginator [length]="total()" [pageIndex]="page() - 1" [pageSize]="pageSize()" [pageSizeOptions]="[10, 20, 50]" (page)="onPage($event)" />
      }
    </section>
  `,
  styleUrl: '../../../shared/ui/list-page.scss',
  styles: `
    .name { font-weight: 600; color: var(--ff-text); text-decoration: none; }
    .name:hover { color: var(--ff-primary-ink); text-decoration: underline; text-decoration-color: var(--ff-accent); text-underline-offset: 3px; }
    .sub { font-size: 14px; color: var(--ff-text-muted); max-width: 360px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .inactive { opacity: 0.6; }
  `,
})
export class CustomersPage implements OnInit {
  private readonly api = inject(CustomersApi);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  private readonly actions = inject(RecordActions);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly router = inject(Router);

  protected readonly columns = ['name', 'contact', 'sites', 'status', 'actions'];
  protected readonly search = signal('');
  protected readonly activeFilter = signal<ActiveFilter>('active');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(20);
  protected readonly state = signal<LoadState>('loading');
  protected readonly rows = signal<Customer[]>([]);
  protected readonly total = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly hasFilters = computed(() => !!this.search() || this.activeFilter() !== 'active');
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

  protected openForm(c: Customer | null): void {
    this.dialog.open(CustomerFormDialog, { data: c, width: '560px', maxWidth: '96vw' }).afterClosed()
      .pipe(filter((saved): saved is Customer => !!saved))
      .subscribe((saved) => { this.notify.success(c ? `${saved.name} was updated.` : `${saved.name} was added.`); this.load(); });
  }

  protected deactivate(c: Customer): void {
    this.actions.deactivate(c.name, 'No new sites or jobs can be created for this customer. Existing jobs and history are kept, and you can reactivate it later.',
      () => this.api.setActive(c.id, false), () => this.load());
  }

  protected reactivate(c: Customer): void {
    this.actions.reactivate(c.name, () => this.api.setActive(c.id, true), () => this.load());
  }

  protected remove(c: Customer): void {
    this.actions.delete(c.name, () => this.api.delete(c.id), () => this.load());
  }
}
