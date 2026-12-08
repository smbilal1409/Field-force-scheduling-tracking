import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { applyServerErrors, problemMessage } from '../../../core/api/problem';
import { AuthService } from '../../../core/auth/auth.service';

interface DemoAccount {
  label: string;
  hint: string;
  email: string;
  icon: string;
}

@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule, RouterLink,
    MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** ?returnUrl=... – where to go after login (set by the guard or the 401 interceptor). */
  readonly returnUrl = input<string | undefined>();

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly submitting = signal(false);
  protected readonly hidePassword = signal(true);
  protected readonly errorBanner = signal<string | null>(null);

  protected readonly demoAccounts: DemoAccount[] = [
    { label: 'Planner', hint: 'Plan & assign jobs', email: 'planner@fieldforce.local', icon: 'event_note' },
    { label: 'Admin', hint: 'Staff & records', email: 'admin@fieldforce.local', icon: 'admin_panel_settings' },
    { label: 'Field staff', hint: "Today's jobs", email: 'staff1@fieldforce.local', icon: 'engineering' },
  ];
  /** The demo card the user picked (highlighted). The password is filled in but never shown as text on the page. */
  protected readonly selectedDemo = signal<string | null>(null);

  protected useDemo(account: DemoAccount): void {
    this.form.setValue({ email: account.email, password: 'Demo@123' });
    this.hidePassword.set(true);
    this.selectedDemo.set(account.email);
    this.errorBanner.set(null);
  }

  protected submit(): void {
    this.errorBanner.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);

    this.auth.login(email.trim(), password).subscribe({
      next: (user) => {
        // Only follow returnUrl to pages inside the app (never an absolute URL to another site).
        const target = this.returnUrl()?.startsWith('/') && !this.returnUrl()?.startsWith('//')
          ? this.returnUrl()!
          : this.auth.landingPath(user.role);
        void this.router.navigateByUrl(target);
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        if (error instanceof HttpErrorResponse && error.status === 400) {
          const other = applyServerErrors(this.form, error);
          if (other.length) this.errorBanner.set(other.join(' '));
          return;
        }
        if (error instanceof HttpErrorResponse && error.status === 429) {
          this.errorBanner.set('Too many attempts. Please wait a minute and try again.');
          return;
        }
        this.errorBanner.set(problemMessage(error)); // 401 wrong credentials, 403 deactivated, 0 offline
      },
    });
  }
}
