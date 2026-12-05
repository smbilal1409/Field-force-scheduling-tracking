import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Observable, Subject, filter, map, switchMap } from 'rxjs';
import { ProblemDetails, problemMessage } from '../../../core/api/problem';
import { Job } from '../../../core/models/job';
import { ConfirmService } from '../../../core/ui/confirm.service';
import { NotificationService } from '../../../core/ui/notification.service';
import { AssignDialog } from './assign.dialog';
import { JobFormData, JobFormDialog } from './job-form.dialog';
import { JobsApi } from './jobs.api';

/**
 * Every planner action on a job (create, edit, assign, unassign, delete) in one place, so the
 * list, the day view, the week view and the detail panel behave identically – especially when
 * the server answers 409 because another planner changed the job first.
 *
 * `changed$` emits after any successful change; open pages listen to it and reload.
 */
@Injectable({ providedIn: 'root' })
export class JobCommands {
  private readonly api = inject(JobsApi);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotificationService);

  private readonly changedSubject = new Subject<Job | null>();
  readonly changed$ = this.changedSubject.asObservable();

  create(defaults?: JobFormData['defaults']): void {
    this.dialog
      .open<JobFormDialog, JobFormData, Job>(JobFormDialog, { data: { job: null, defaults }, width: '640px', maxWidth: '96vw' })
      .afterClosed()
      .pipe(filter((j): j is Job => !!j))
      .subscribe((j) => this.done(j, j.assignedUserName ? `Job created and assigned to ${j.assignedUserName}.` : 'Job created – it is waiting to be assigned.'));
  }

  edit(job: Job): void {
    this.dialog
      .open<JobFormDialog, JobFormData, Job>(JobFormDialog, { data: { job }, width: '640px', maxWidth: '96vw' })
      .afterClosed()
      .pipe(filter((j): j is Job => !!j))
      .subscribe((j) => this.done(j, 'Job updated.'));
  }

  /** Opens the staff picker, then assigns. */
  chooseAndAssign(job: Job): void {
    this.dialog
      .open<AssignDialog, Job, number>(AssignDialog, { data: job, width: '520px', maxWidth: '96vw' })
      .afterClosed()
      .pipe(filter((id): id is number => typeof id === 'number'))
      .subscribe((userId) => this.assign(job, userId));
  }

  /** Direct assignment (e.g. drag & drop on the day view). */
  assign(job: Job, userId: number): void {
    this.api.assign(job.id, userId, job.rowVersion).subscribe({
      next: (j) => this.done(j, `Assigned to ${j.assignedUserName}.`),
      error: (e) => this.fail(e),
    });
  }

  unassign(job: Job): void {
    this.confirm
      .ask({ title: 'Unassign this job?', message: `${job.assignedUserName} will no longer see “${job.title}”. It goes back to the unassigned list.`, confirmText: 'Unassign', danger: true })
      .pipe(filter(Boolean), switchMap(() => this.api.unassign(job.id, job.rowVersion)))
      .subscribe({ next: (j) => this.done(j, 'Job unassigned.'), error: (e) => this.fail(e) });
  }

  delete(job: Job): Observable<boolean> {
    const result = new Subject<boolean>();
    this.confirm
      .ask({ title: 'Delete this job?', message: `“${job.title}” and its status history will be removed. This cannot be undone.`, confirmText: 'Delete', danger: true })
      .pipe(filter(Boolean), switchMap(() => this.api.delete(job.id, job.rowVersion).pipe(map(() => true))))
      .subscribe({
        next: () => { this.done(null, 'Job deleted.'); result.next(true); result.complete(); },
        error: (e) => { this.fail(e); result.next(false); result.complete(); },
      });
    return result;
  }

  private done(job: Job | null, message: string): void {
    this.notify.success(message);
    this.changedSubject.next(job);
  }

  /**
   * 409 concurrency_conflict = another planner saved first. We never overwrite their change:
   * explain what happened and reload so this planner sees the current state.
   */
  private fail(error: unknown): void {
    const problem = error instanceof HttpErrorResponse ? (error.error as ProblemDetails | null) : null;
    if (error instanceof HttpErrorResponse && error.status === 409 && problem?.code === 'concurrency_conflict') {
      this.confirm
        .ask({ title: 'This job was just changed by someone else', message: problem.detail ?? 'Reload to see the latest version.', confirmText: 'Reload', cancelText: 'Close' })
        .subscribe(() => this.changedSubject.next(null)); // reload either way – the old copy is stale
      return;
    }
    this.notify.error(problemMessage(error));
    if (error instanceof HttpErrorResponse && error.status === 409) this.changedSubject.next(null);
  }
}
