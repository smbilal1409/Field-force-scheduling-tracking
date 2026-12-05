import { HttpErrorResponse } from '@angular/common/http';

/** RFC 7807 body the API returns for every error (see backend ProblemMapper). */
export interface ProblemDetails {
  status?: number;
  title?: string;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

/** Turns any HTTP error into one sentence a user can understand. */
export function problemMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Cannot reach the server. Check your connection and try again.';
    const body = error.error as ProblemDetails | null;
    if (body?.detail) return body.detail;
    if (body?.title) return body.title;
    if (error.status >= 500) return 'The server had a problem. Please try again in a moment.';
    return `Request failed (${error.status}).`;
  }
  return 'Something went wrong. Please try again.';
}

/**
 * Puts server validation errors (ProblemDetails "errors": { field: [messages] }) under the
 * matching form controls as a "server" error. Returns the messages for fields the form does
 * not have, so the caller can show them in a banner or snackbar instead of losing them.
 */
export function applyServerErrors(
  form: { get(path: string): { setErrors(e: Record<string, string> | null): void; markAsTouched(): void } | null },
  error: unknown,
): string[] {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) return [];
  const errors = (error.error as ProblemDetails | null)?.errors ?? {};
  const unmatched: string[] = [];
  for (const [field, messages] of Object.entries(errors)) {
    const control = form.get(field) ?? form.get(field.charAt(0).toLowerCase() + field.slice(1));
    if (control) {
      control.setErrors({ server: messages[0] });
      control.markAsTouched();
    } else {
      unmatched.push(...messages);
    }
  }
  return unmatched;
}
