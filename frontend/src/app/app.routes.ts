import { Routes } from '@angular/router';

// Lazy-loaded routes: each page's code is downloaded only when it is opened.
export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage), title: 'FieldForce' },
  { path: '**', redirectTo: '' },
];
