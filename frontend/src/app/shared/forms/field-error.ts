import { AbstractControl } from '@angular/forms';

/**
 * One message per control for <mat-error>, shared by every form so wording is consistent.
 * A "server" error (set by applyServerErrors) always wins: it is the API's own message.
 */
export function fieldError(control: AbstractControl | null): string {
  const e = control?.errors;
  if (!e) return '';
  if (e['server']) return e['server'] as string;
  if (e['required']) return 'This field is required.';
  if (e['email']) return 'Enter a valid email address.';
  if (e['minlength']) return `Must be at least ${e['minlength'].requiredLength} characters.`;
  if (e['maxlength']) return `Must be ${e['maxlength'].requiredLength} characters or fewer.`;
  if (e['min']) return `Must be at least ${e['min'].min}.`;
  if (e['max']) return `Must be at most ${e['max'].max}.`;
  if (e['pattern']) return 'This value has the wrong format.';
  return 'Invalid value.';
}
