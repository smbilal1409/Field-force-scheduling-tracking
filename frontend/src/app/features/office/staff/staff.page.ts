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
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, debounceTime, distinctUntilChanged, filter, switchMap } from 'rxjs';
import { problemMessage } from '../../../core/api/problem';
import { AuthService } from '../../../core/auth/auth.service';
import { ROLE_LABELS, User, UserRole } from '../../../core/models/user';
import { ConfirmService } from '../../../core/ui/confirm.service';
import { NotificationService } from '../../../core/ui/notification.service';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { LoadState, StateView } from '../../../shared/ui/state-view/state-view';
import { StaffApi } from './staff.api';
import { UserFormData, UserFormDialog } from './user-form.dialog';

type ActiveFilter = 'active' | 'inactive' | 'all';

@Component({
  selector: 'app-staff-page',
  imports: [
    PageHeader, StateView, MatTableModule, MatPaginatorModule, MatButtonModule, MatButtonToggleModule,
    MatFormFieldModule, MatInputModule, MatSelectModule, MatIconModule, MatMenuModule, MatTooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './staff.page.html',
  styleUrl: '../../../shared/ui/list-page.scss',
})
export class StaffPage implements OnInit {
  private readonly api = inject(StaffApi);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly roleLabels = ROLE_LABELS;
  protected readonly isAdmin = computed(() => this.auth.role() === 'Admin');
  protected readonly currentUserId = computed(() => this.auth.user()?.id);
  protected readonly columns = ['name', 'role', 'phone', 'status', 'actions'];

  // filters & paging
  protected readonly search = signal('');
  protected readonly role = signal<UserRole | null>(null);
  protected readonly activeFilter = signal<ActiveFilter>('active');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(20);

  // data & state
  protected readonly state = signal<LoadState>('loading');
  protected readonly users = signal<User[]>([]);
  protected readonly total = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly busyId = signal<number | null>(null);

  protected readonly hasFilters = computed(() => !!this.search() || this.role() !== null || this.activeFilter() !== 'active');

  private readonly searchInput$ = new Subject<string>();

  ngOnInit(): void {
    // Wait until typing pauses for 300 ms before searching, so we do not send a request per key.
    this.searchInput$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => {
        this.search.set(term);
        this.page.set(1);
        this.load();
      });
    this.load();
  }

  load(): void {
    this.state.set('loading');
    const active = this.activeFilter() === 'all' ? null : this.activeFilter() === 'active';
    this.api
      .list({ search: this.search().trim() || null, role: this.role(), active, page: this.page(), pageSize: this.pageSize() })
      .subscribe({
        next: (res) => {
          this.users.set(res.items);
          this.total.set(res.total);
          this.state.set('ready');
        },
        error: (e) => {
          this.error.set(problemMessage(e));
          this.state.set('error');
        },
      });
  }

  protected onSearch(term: string): void {
    this.searchInput$.next(term);
  }

  protected onRole(role: UserRole | null): void {
    this.role.set(role);
    this.page.set(1);
    this.load();
  }

  protected onActive(value: ActiveFilter): void {
    this.activeFilter.set(value);
    this.page.set(1);
    this.load();
  }

  protected onPage(e: PageEvent): void {
    this.page.set(e.pageIndex + 1);
    this.pageSize.set(e.pageSize);
    this.load();
  }

  protected clearFilters(): void {
    this.search.set('');
    this.role.set(null);
    this.activeFilter.set('active');
    this.page.set(1);
    this.load();
  }

  protected roleLabel(role: UserRole): string {
    return ROLE_LABELS[role];
  }

  protected initials(name: string): string {
    return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
  }

  protected openForm(user: User | null): void {
    this.dialog
      .open<UserFormDialog, UserFormData, User>(UserFormDialog, { data: { user }, width: '560px', maxWidth: '96vw', autoFocus: 'first-tabbable' })
      .afterClosed()
      .pipe(filter((saved): saved is User => !!saved))
      .subscribe((saved) => {
        this.notify.success(user ? `${saved.fullName} was updated.` : `${saved.fullName} was added.`);
        this.load();
      });
  }

  protected deactivate(user: User): void {
    this.confirm
      .ask({
        title: `Deactivate ${user.fullName}?`,
        message: 'They will be signed out and will not be able to log in. Location sharing stops immediately. Their job history is kept, and you can reactivate the account later.',
        confirmText: 'Deactivate',
        danger: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.busyId.set(user.id);
          return this.api.setActive(user.id, false);
        }),
      )
      .subscribe({
        next: (u) => {
          this.busyId.set(null);
          this.notify.success(`${u.fullName} was deactivated.`);
          this.load();
        },
        error: (e) => {
          this.busyId.set(null);
          this.notify.error(problemMessage(e));
        },
      });
  }

  protected remove(user: User): void {
    this.confirm
      .ask({
        title: `Delete ${user.fullName}?`,
        message: 'This cannot be undone. Only accounts with no jobs, history or location records can be deleted – for anyone else, deactivate instead.',
        confirmText: 'Delete',
        danger: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.busyId.set(user.id);
          return this.api.delete(user.id);
        }),
      )
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.notify.success(`${user.fullName} was deleted.`);
          this.load();
        },
        error: (e) => {
          this.busyId.set(null);
          this.notify.error(problemMessage(e));
        },
      });
  }

  protected activate(user: User): void {
    this.busyId.set(user.id);
    this.api.setActive(user.id, true).subscribe({
      next: (u) => {
        this.busyId.set(null);
        this.notify.success(`${u.fullName} can sign in again.`);
        this.load();
      },
      error: (e) => {
        this.busyId.set(null);
        this.notify.error(problemMessage(e));
      },
    });
  }
}
