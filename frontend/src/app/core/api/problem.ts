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
