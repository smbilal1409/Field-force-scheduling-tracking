import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { applyServerErrors, problemMessage } from '../../../core/api/problem';
import { Customer } from '../../../core/models/customer';
import { fieldError } from '../../../shared/forms/field-error';
import { CustomersApi } from './customers.api';

@Component({
  selector: 'app-customer-form-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit customer' : 'Add a customer' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content class="fields">
        @if (banner(); as m) { <div class="banner" role="alert"><mat-icon>error_outline</mat-icon>{{ m }}</div> }
        <mat-form-field>
          <mat-label>Customer name</mat-label>
          <input matInput formControlName="name" maxlength="150" />
          <mat-error>{{ err('name') }}</mat-error>
        </mat-form-field>
        <h3 class="section">Main contact</h3>
        <mat-form-field>
          <mat-label>Contact name (optional)</mat-label>
          <input matInput formControlName="contactName" maxlength="120" />
          <mat-error>{{ err('contactName') }}</mat-error>
        </mat-form-field>
        <div class="row">
          <mat-form-field>
            <mat-label>Phone (optional)</mat-label>
            <input matInput formControlName="contactPhone" type="tel" inputmode="tel" />
            <mat-error>{{ err('contactPhone') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Email (optional)</mat-label>
            <input matInput formControlName="contactEmail" type="email" inputmode="email" />
            <mat-error>{{ err('contactEmail') }}</mat-error>
          </mat-form-field>
        </div>
        <mat-form-field>
          <mat-label>Notes (optional)</mat-label>
          <textarea matInput formControlName="notes" rows="3" maxlength="1000"></textarea>
          <mat-hint align="end">{{ form.controls.notes.value.length }}/1000</mat-hint>
          <mat-error>{{ err('notes') }}</mat-error>
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="saving()">Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()" class="submit">
          @if (saving()) { <mat-spinner diameter="18" /> } @else { {{ data ? 'Save changes' : 'Add customer' }} }
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .fields { display: grid; gap: var(--ff-space-2); padding-top: var(--ff-space-2) !important; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ff-space-3); }
    @media (max-width: 599.98px) { .row { grid-template-columns: 1fr; } }
    .section { font-size: 14px; font-weight: 600; color: var(--ff-text-muted); margin: var(--ff-space-2) 0 0; }
    mat-form-field { width: 100%; }
    .banner { display: flex; gap: var(--ff-space-2); align-items: center; padding: var(--ff-space-3); border-radius: var(--ff-radius-control); background: var(--ff-danger-soft); color: var(--ff-warn); }
    .submit { min-width: 140px; } .submit mat-spinner { margin: 0 auto; }
  `,
})
export class CustomerFormDialog {
  protected readonly data = inject<Customer | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CustomerFormDialog, Customer>);
  private readonly api = inject(CustomersApi);

  protected readonly saving = signal(false);
  protected readonly banner = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.data?.name ?? '', [Validators.required, Validators.maxLength(150)]],
    contactName: [this.data?.contactName ?? '', [Validators.maxLength(120)]],
    contactPhone: [this.data?.contactPhone ?? '', [Validators.maxLength(30), Validators.pattern(/^[0-9+()\-\s]*$/)]],
    contactEmail: [this.data?.contactEmail ?? '', [Validators.email, Validators.maxLength(190)]],
    notes: [this.data?.notes ?? '', [Validators.maxLength(1000)]],
  });

  protected err(name: string): string {
    return fieldError(this.form.get(name));
  }

  protected save(): void {
    this.banner.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const body = {
      name: v.name.trim(),
      contactName: v.contactName.trim() || null,
      contactPhone: v.contactPhone.trim() || null,
      contactEmail: v.contactEmail.trim() || null,
      notes: v.notes.trim() || null,
    };
    this.saving.set(true);
    (this.data ? this.api.update(this.data.id, body) : this.api.create(body)).subscribe({
      next: (c) => this.ref.close(c),
      error: (e: unknown) => {
        this.saving.set(false);
        const other = e instanceof HttpErrorResponse && e.status === 400 ? applyServerErrors(this.form, e) : [problemMessage(e)];
        if (other.length) this.banner.set(other.join(' '));
      },
    });
  }
}
