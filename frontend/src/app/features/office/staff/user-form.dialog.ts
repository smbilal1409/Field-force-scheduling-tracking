import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { applyServerErrors, problemMessage } from '../../../core/api/problem';
import { AuthService } from '../../../core/auth/auth.service';
import { ROLE_LABELS, User, UserRole } from '../../../core/models/user';
import { StaffApi } from './staff.api';

export interface UserFormData {
  user: User | null; // null = create
}

/** Same rule as the server (UserValidators.cs): at least one letter and one digit. */
function letterAndDigit(control: AbstractControl): ValidationErrors | null {
  const v = (control.value as string) ?? '';
  if (!v) return null;
  return /[A-Za-z]/.test(v) && /\d/.test(v) ? null : { letterAndDigit: true };
}

@Component({
  selector: 'app-user-form-dialog',
  imports: [
    ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, MatIconModule, MatProgressSpinnerModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ isEdit ? 'Edit ' + data.user!.fullName : 'Add a person' }}</h2>

    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content class="fields">
        @if (banner(); as message) {
          <div class="banner" role="alert"><mat-icon>error_outline</mat-icon>{{ message }}</div>
        }

        <mat-form-field>
          <mat-label>Full name</mat-label>
          <input matInput formControlName="fullName" autocomplete="off" maxlength="120" />
          <mat-error>{{ errorFor('fullName') }}</mat-error>
        </mat-form-field>

        <mat-form-field>
          <mat-label>Email</mat-label>
          <input matInput formControlName="email" type="email" inputmode="email" autocomplete="off" />
          <mat-hint>Used to sign in.</mat-hint>
          <mat-error>{{ errorFor('email') }}</mat-error>
        </mat-form-field>

        <div class="row">
          <mat-form-field>
            <mat-label>Role</mat-label>
            <mat-select formControlName="role">
              @for (role of roleOptions(); track role) {
                <mat-option [value]="role">{{ roleLabels[role] }}</mat-option>
              }
            </mat-select>
            @if (!isAdmin()) { <mat-hint>Planners can add field staff only.</mat-hint> }
            <mat-error>{{ errorFor('role') }}</mat-error>
          </mat-form-field>

          <mat-form-field>
            <mat-label>Phone (optional)</mat-label>
            <input matInput formControlName="phone" type="tel" inputmode="tel" autocomplete="off" />
            <mat-error>{{ errorFor('phone') }}</mat-error>
          </mat-form-field>
        </div>

        <mat-form-field>
          <mat-label>{{ isEdit ? 'New password (leave empty to keep the current one)' : 'Password' }}</mat-label>
          <input matInput [formControlName]="passwordField" [type]="hidePassword() ? 'password' : 'text'" autocomplete="new-password" />
          <button mat-icon-button matSuffix type="button" (click)="hidePassword.set(!hidePassword())"
                  [attr.aria-label]="hidePassword() ? 'Show password' : 'Hide password'">
            <mat-icon>{{ hidePassword() ? 'visibility' : 'visibility_off' }}</mat-icon>
          </button>
          <mat-hint>At least 8 characters, with a letter and a number.</mat-hint>
          <mat-error>{{ errorFor(passwordField) }}</mat-error>
        </mat-form-field>
      </mat-dialog-content>

      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="saving()">Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">
          @if (saving()) { <mat-spinner diameter="18" /> } @else { {{ isEdit ? 'Save changes' : 'Add person' }} }
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .fields { display: grid; gap: var(--ff-space-2); padding-top: var(--ff-space-2) !important; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: var(--ff-space-3); }
    @media (max-width: 599.98px) { .row { grid-template-columns: 1fr; } }
    mat-form-field { width: 100%; }
    .banner { display: flex; gap: var(--ff-space-2); align-items: center; padding: var(--ff-space-3);
              border-radius: var(--ff-radius-control); background: var(--ff-danger-soft); color: var(--ff-warn); }
    button[type=submit] { min-width: 132px; }
    button[type=submit] mat-spinner { margin: 0 auto; }
  `,
})
export class UserFormDialog {
  protected readonly data = inject<UserFormData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<UserFormDialog, User>);
  private readonly api = inject(StaffApi);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly isEdit = this.data.user !== null;
  protected readonly passwordField = this.isEdit ? 'newPassword' : 'password';
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly saving = signal(false);
  protected readonly hidePassword = signal(true);
  protected readonly banner = signal<string | null>(null);

  protected readonly isAdmin = computed(() => this.auth.role() === 'Admin');
  protected readonly roleOptions = computed<UserRole[]>(() =>
    this.isAdmin() ? ['FieldStaff', 'Planner', 'Admin'] : ['FieldStaff'],
  );

  protected readonly form = this.fb.nonNullable.group({
    fullName: [this.data.user?.fullName ?? '', [Validators.required, Validators.maxLength(120)]],
    email: [this.data.user?.email ?? '', [Validators.required, Validators.email, Validators.maxLength(190)]],
    role: [this.data.user?.role ?? ('FieldStaff' as UserRole), [Validators.required]],
    phone: [this.data.user?.phone ?? '', [Validators.maxLength(30), Validators.pattern(/^[0-9+()\-\s]*$/)]],
    password: ['', this.isEdit ? [] : [Validators.required, Validators.minLength(8), Validators.maxLength(72), letterAndDigit]],
    newPassword: ['', this.isEdit ? [Validators.minLength(8), Validators.maxLength(72), letterAndDigit] : []],
  });

  constructor() {
    // You cannot change your own role (the server refuses too) – lock the field to make that obvious.
    if (this.isEdit && this.data.user!.id === this.auth.user()?.id) this.form.controls.role.disable();
  }

  protected errorFor(field: string): string {
    const c = this.form.get(field);
    if (!c?.errors) return '';
    if (c.errors['server']) return c.errors['server'] as string;
    if (c.errors['required']) return 'This field is required.';
    if (c.errors['email']) return 'Enter a valid email address.';
    if (c.errors['minlength']) return `Must be at least ${c.errors['minlength'].requiredLength} characters.`;
    if (c.errors['maxlength']) return `Must be ${c.errors['maxlength'].requiredLength} characters or fewer.`;
    if (c.errors['letterAndDigit']) return 'Must contain a letter and a number.';
    if (c.errors['pattern']) return 'Digits, spaces, +, - and brackets only.';
    return 'Invalid value.';
  }

  protected save(): void {
    this.banner.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const phone = v.phone.trim() || null;
    this.saving.set(true);

    const request$ = this.isEdit
      ? this.api.update(this.data.user!.id, {
          fullName: v.fullName.trim(), email: v.email.trim(), role: v.role, phone, newPassword: v.newPassword || null,
        })
      : this.api.create({ fullName: v.fullName.trim(), email: v.email.trim(), password: v.password, role: v.role, phone });

    request$.subscribe({
      next: (user) => this.ref.close(user),
      error: (error: unknown) => {
        this.saving.set(false);
        if (error instanceof HttpErrorResponse && error.status === 400) {
          const other = applyServerErrors(this.form, error);
          if (other.length) this.banner.set(other.join(' '));
          return;
        }
        this.banner.set(problemMessage(error));
      },
    });
  }
}
