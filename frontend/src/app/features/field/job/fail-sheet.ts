import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

/**
 * "Mark as failed" asks for a reason (the API requires one). A bottom sheet suits a phone better
 * than a centred dialog: it opens where the thumb already is. Common reasons are one tap.
 */
@Component({
  selector: 'app-fail-sheet',
  imports: [FormsModule, MatButtonModule, MatChipsModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Why couldn't the job be done?</h2>
    <p class="ff-muted">The planner sees this reason. A failed job cannot be restarted.</p>
    <mat-chip-listbox aria-label="Common reasons" (change)="pick($event.value)">
      @for (r of quick; track r) { <mat-chip-option [value]="r">{{ r }}</mat-chip-option> }
    </mat-chip-listbox>
    <mat-form-field class="reason">
      <mat-label>Reason</mat-label>
      <textarea matInput rows="3" maxlength="500" [ngModel]="reason()" (ngModelChange)="reason.set($event); touched.set(true)"></textarea>
      <mat-hint align="end">{{ reason().length }}/500</mat-hint>
    </mat-form-field>
    @if (touched() && !reason().trim()) { <p class="error" role="alert">Please give a reason.</p> }
    <div class="actions">
      <button mat-stroked-button (click)="ref.dismiss()">Cancel</button>
      <button mat-flat-button class="danger" [disabled]="!reason().trim()" (click)="ref.dismiss(reason().trim())">Mark as failed</button>
    </div>
  `,
  styles: `
    :host { display: block; padding: var(--ff-space-2) var(--ff-space-1) var(--ff-space-4); }
    h2 { font-size: 19px; font-weight: 600; margin: 0 0 var(--ff-space-1); }
    p { margin: 0 0 var(--ff-space-3); }
    .reason { width: 100%; margin-top: var(--ff-space-3); }
    .error { color: var(--ff-warn); font-size: 14px; margin: -8px 0 var(--ff-space-2); }
    .actions { display: grid; grid-template-columns: 1fr 1.4fr; gap: var(--ff-space-3); }
    .actions button { height: 52px; font-size: 16px; }
    .danger { --mat-button-filled-container-color: var(--ff-warn); --mat-button-filled-label-text-color: #fff; }
  `,
})
export class FailSheet {
  protected readonly ref = inject(MatBottomSheetRef<FailSheet, string>);
  protected readonly reason = signal('');
  protected readonly touched = signal(false);
  protected readonly quick = ['Customer not on site', 'No access to the site', 'Parts or tools missing', 'Unsafe to work', 'Ran out of time'];

  protected pick(value: string | null): void {
    if (value) this.reason.set(value);
  }
}
