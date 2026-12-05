import { Injectable, inject } from '@angular/core';
import { Observable, filter, switchMap } from 'rxjs';
import { problemMessage } from '../api/problem';
import { ConfirmService } from './confirm.service';
import { NotificationService } from './notification.service';

/**
 * The same confirm → call API → snackbar flow for deactivate / reactivate / delete on every list page,
 * so all of them behave (and read) the same way.
 */
@Injectable({ providedIn: 'root' })
export class RecordActions {
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);

  deactivate(name: string, consequence: string, call: () => Observable<unknown>, done: () => void): void {
    this.confirm
      .ask({ title: `Deactivate ${name}?`, message: consequence, confirmText: 'Deactivate', danger: true })
      .pipe(filter(Boolean), switchMap(call))
      .subscribe({ next: () => { this.notify.success(`${name} was deactivated.`); done(); }, error: (e) => this.notify.error(problemMessage(e)) });
  }

  reactivate(name: string, call: () => Observable<unknown>, done: () => void): void {
    call().subscribe({ next: () => { this.notify.success(`${name} is active again.`); done(); }, error: (e) => this.notify.error(problemMessage(e)) });
  }

  /** If the server refuses (409: still has sites/jobs), its message explains why and suggests deactivating. */
  delete(name: string, call: () => Observable<unknown>, done: () => void): void {
    this.confirm
      .ask({ title: `Delete ${name}?`, message: 'This cannot be undone.', confirmText: 'Delete', danger: true })
      .pipe(filter(Boolean), switchMap(call))
      .subscribe({ next: () => { this.notify.success(`${name} was deleted.`); done(); }, error: (e) => this.notify.error(problemMessage(e)) });
  }
}
