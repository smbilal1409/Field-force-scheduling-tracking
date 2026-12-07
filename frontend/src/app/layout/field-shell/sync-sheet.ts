import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { filter } from 'rxjs';
import { Outbox } from '../../core/offline/outbox.service';
import { ConfirmService } from '../../core/ui/confirm.service';

/** What is still on the phone: waiting items (sent automatically) and refused items (need a decision). */
@Component({
  selector: 'app-sync-sheet',
  imports: [DatePipe, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Saved on this phone</h2>
    <p class="ff-muted">
      @if (!outbox.online()) { You are offline. These will be sent automatically when the connection is back. }
      @else if (outbox.syncing()) { Sending now… }
      @else { These are sent automatically. }
    </p>

    @if (outbox.items().length === 0) {
      <div class="done"><mat-icon>cloud_done</mat-icon> Everything has been sent.</div>
    }

    <ul>
      @for (i of outbox.rejected(); track i.id) {
        <li class="rejected">
          <mat-icon>error</mat-icon>
          <div class="text"><strong>{{ i.label }}</strong><span class="reason">{{ i.lastError }}</span></div>
          <button mat-button (click)="discard(i.id, i.label)">Discard</button>
        </li>
      }
      @for (i of outbox.pending(); track i.id) {
        <li>
          <mat-icon>schedule_send</mat-icon>
          <div class="text"><strong>{{ i.label }}</strong><span class="ff-muted small">Saved {{ i.createdAt | date: 'HH:mm' }}{{ i.attempts ? ' · ' + i.attempts + ' attempt(s)' : '' }}</span></div>
        </li>
      }
    </ul>

    <div class="actions">
      <button mat-stroked-button (click)="ref.dismiss()">Close</button>
      <button mat-flat-button (click)="outbox.flush()" [disabled]="!outbox.online() || outbox.syncing() || outbox.pending().length === 0">
        <mat-icon>sync</mat-icon> Send now
      </button>
    </div>
  `,
  styles: `
    :host { display: block; padding: var(--ff-space-2) var(--ff-space-1) var(--ff-space-4); }
    h2 { font-size: 19px; font-weight: 600; margin: 0; color: var(--ff-text); }
    p { margin: 4px 0 var(--ff-space-4); }
    ul { list-style: none; margin: 0 0 var(--ff-space-4); padding: 0; display: grid; gap: var(--ff-space-2); max-height: 50vh; overflow: auto; }
    li { display: flex; align-items: center; gap: var(--ff-space-3); padding: var(--ff-space-3); border: 1px solid var(--ff-border); border-radius: var(--ff-radius-control); background: var(--ff-surface); }
    li mat-icon { color: var(--ff-primary); }
    .rejected { border-color: var(--ff-status-failed-line); background: var(--ff-danger-soft); }
    .rejected mat-icon { color: var(--ff-warn); }
    .text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .reason { font-size: 13px; color: var(--ff-warn); }
    .small { font-size: 13px; }
    .done { display: flex; align-items: center; gap: 8px; padding: var(--ff-space-3); border-radius: var(--ff-radius-control); background: var(--ff-success-soft); color: var(--ff-success); margin-bottom: var(--ff-space-3); font-weight: 500; }
    .actions { display: grid; grid-template-columns: 1fr 1.4fr; gap: var(--ff-space-3); }
    .actions button { height: 52px; }
  `,
})
export class SyncSheet {
  protected readonly outbox = inject(Outbox);
  protected readonly ref = inject(MatBottomSheetRef<SyncSheet>);
  private readonly confirm = inject(ConfirmService);

  protected discard(id: string, label: string): void {
    this.confirm
      .ask({ title: 'Discard this change?', message: `“${label}” was refused by the server and will be removed from this phone. This cannot be undone.`, confirmText: 'Discard', danger: true })
      .pipe(filter(Boolean))
      .subscribe(() => void this.outbox.discard(id));
  }
}
