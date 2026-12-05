import { Component, inject } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {
  constructor() {
    // Use the rounded Material icon font (loaded in index.html) for every <mat-icon>.
    inject(MatIconRegistry).setDefaultFontSetClass('material-icons-round');
  }
}
