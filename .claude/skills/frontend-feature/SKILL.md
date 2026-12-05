---
name: frontend-feature
description: Patterns for adding a FieldForce Angular feature – feature folder, api service, signals, loading/empty/error states, reactive forms with server-error mapping, confirm dialogs, snackbars, role-guarded routes, mobile field screens. Use whenever writing or changing Angular code in this repo.
---

# Angular feature pattern

## Folder
```
src/app/features/office/jobs/
  jobs.api.ts            // HttpClient calls only, typed
  jobs.routes.ts         // lazy routes, guarded
  job-list/job-list.component.ts|html|scss
  job-form/job-form.dialog.ts
```
Standalone components, `ChangeDetectionStrategy.OnPush`, `inject()`, signals. Models in `core/models/*.ts` matching backend DTOs (camelCase).

## API service
```ts
@Injectable({ providedIn: 'root' })
export class JobsApi {
  private http = inject(HttpClient);
  list(q: JobQuery) { return this.http.get<JobDto[]>('/api/jobs', { params: toParams(q) }); }
  assign(id: number, body: { userId: number; rowVersion: number }) { return this.http.post<JobDto>(`/api/jobs/${id}/assign`, body); }
}
```
Always relative `/api/...` (dev proxy and nginx both forward it).

## Three states – every data screen
```ts
state = signal<'loading' | 'ready' | 'error'>('loading');
jobs = signal<JobDto[]>([]);
error = signal<string | null>(null);
load() {
  this.state.set('loading');
  this.api.list(this.query()).subscribe({
    next: d => { this.jobs.set(d); this.state.set('ready'); },
    error: e => { this.error.set(problemMessage(e)); this.state.set('error'); },
  });
}
```
```html
<app-state-view [state]="state()" [empty]="jobs().length === 0" [error]="error()" (retry)="load()"
                emptyIcon="event_busy" emptyTitle="No jobs for this day" emptyText="Create a job to get started.">
  <!-- content -->
</app-state-view>
```

## Forms
- Reactive forms, typed (`fb.nonNullable.group`). Client validators mirror server rules. Show `<mat-error>` per control.
- Server errors: on 400 call `applyServerErrors(form, err)` (shared helper) – maps ProblemDetails `errors[field]` onto `form.get(field)?.setErrors({ server: msg })`; unknown fields → snackbar.
- Disable the submit button while saving; show a spinner in it.
- Success → `notify.success('Job saved')`. 409 → open the shared conflict dialog ("changed by someone else – reload").

## Destructive actions
`confirm.ask({ title: 'Delete job?', message: '...', confirmText: 'Delete', danger: true })` returns `Observable<boolean>`; only proceed on true.

## Routes & roles
```ts
{ path: 'office', component: OfficeShell, canActivate: [roleGuard(['Admin','Planner'])], children: [...] }
{ path: 'field',  component: FieldShell,  canActivate: [roleGuard(['FieldStaff'])], children: [...] }
```
The interceptor adds the bearer token and logs out on 401. Hiding a button is UX only – the server is the real check.

## Field (phone) screens
- Design at 375px first. Primary action in a sticky bottom bar (`position: sticky; bottom: 0`), buttons full width, height ≥ 48px.
- Cards instead of tables. Tap-to-call `tel:`, "Open in Maps" `https://www.google.com/maps/dir/?api=1&destination=lat,lng`.
- Writes go through `OutboxService` once M11 exists (so they survive offline).

## Done checklist
loading/empty/error ✔ · confirm on destructive ✔ · success snackbar ✔ · server errors on fields ✔ · role guard ✔ · works at 375px (field) ✔ · `ng build` clean ✔
