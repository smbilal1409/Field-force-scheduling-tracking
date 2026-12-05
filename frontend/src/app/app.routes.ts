import { Routes } from '@angular/router';
import { guestGuard, landingGuard, roleGuard } from './core/auth/auth.guards';
import { OFFICE_ROLES } from './core/models/user';

const comingSoon = () => import('./shared/ui/coming-soon/coming-soon').then((m) => m.ComingSoon);

// Lazy-loaded routes: each page's code is downloaded only when it is first opened.
export const routes: Routes = [
  // "/" → the start page for your role (or login)
  { path: '', pathMatch: 'full', canActivate: [landingGuard], children: [] },

  { path: 'login', title: 'Sign in', canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login.page').then((m) => m.LoginPage) },
  { path: 'status', title: 'System status',
    loadComponent: () => import('./features/system/status.page').then((m) => m.StatusPage) },

  // ---------- office: planners and administrators ----------
  {
    path: 'office',
    canActivate: [roleGuard(OFFICE_ROLES)],
    loadComponent: () => import('./layout/office-shell/office-shell').then((m) => m.OfficeShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard',
        loadComponent: () => import('./features/office/dashboard/dashboard.page').then((m) => m.DashboardPage) },
      // placeholders – each module replaces its line
      { path: 'schedule', title: 'Schedule',
        loadComponent: () => import('./features/office/schedule/schedule.page').then((m) => m.SchedulePage) },
      { path: 'jobs', title: 'Jobs',
        loadComponent: () => import('./features/office/jobs/jobs.page').then((m) => m.JobsPage) },
      { path: 'live-map', title: 'Live map',
        loadComponent: () => import('./features/office/live-map/live-map.page').then((m) => m.LiveMapPage) },
      { path: 'customers', title: 'Customers',
        loadComponent: () => import('./features/office/customers/customers.page').then((m) => m.CustomersPage) },
      { path: 'customers/:id', title: 'Customer',
        loadComponent: () => import('./features/office/customers/customer-detail.page').then((m) => m.CustomerDetailPage) },
      { path: 'sites', title: 'Sites',
        loadComponent: () => import('./features/office/sites/sites.page').then((m) => m.SitesPage) },
      { path: 'staff', title: 'Staff',
        loadComponent: () => import('./features/office/staff/staff.page').then((m) => m.StaffPage) },
    ],
  },

  // ---------- field: staff on their phones ----------
  {
    path: 'field',
    canActivate: [roleGuard(['FieldStaff'])],
    loadComponent: () => import('./layout/field-shell/field-shell').then((m) => m.FieldShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'today' },
      { path: 'today', title: "Today's jobs",
        loadComponent: () => import('./features/field/today/today.page').then((m) => m.TodayPage) },
      { path: 'jobs/:id', title: 'Job',
        loadComponent: () => import('./features/field/job/job.page').then((m) => m.FieldJobPage) },
      { path: 'jobs/:id/report', title: 'Job report',
        loadComponent: () => import('./features/field/report/report.page').then((m) => m.ReportPage) },
    ],
  },

  { path: '**', redirectTo: '' },
];
