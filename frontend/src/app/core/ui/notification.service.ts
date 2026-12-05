import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

/** One way to tell the user that something worked (or did not). "Every save tells the user it succeeded." */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly snackBar = inject(MatSnackBar);

  success(message: string): void {
    this.snackBar.open(message, 'OK', { duration: 3000, panelClass: 'ff-snack-success', horizontalPosition: 'center', verticalPosition: 'bottom' });
  }

  error(message: string): void {
    this.snackBar.open(message, 'Dismiss', { duration: 6000, panelClass: 'ff-snack-error', horizontalPosition: 'center', verticalPosition: 'bottom' });
  }
}
