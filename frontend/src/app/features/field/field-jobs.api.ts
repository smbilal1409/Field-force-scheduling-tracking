import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { Job, JobReport, SubmitReportResult } from '../../core/models/job';
import { Outbox, SendResult } from '../../core/offline/outbox.service';
import { newUuid } from '../../core/util/uuid';

/**
 * Field worker's calls. Status changes go through the Outbox: sent immediately when online,
 * stored on the phone and replayed later when there is no signal. Each carries a fresh
 * clientRequestId so the server applies it exactly once, however many times it is sent.
 */
@Injectable({ providedIn: 'root' })
export class FieldJobsApi {
  private readonly http = inject(HttpClient);
  private readonly outbox = inject(Outbox);

  myJobs(date?: string) {
    const params = date ? new HttpParams().set('date', date) : undefined;
    return this.http.get<Job[]>('/api/me/jobs', { params }).pipe(tap((jobs) => jobs.forEach((j) => this.recent.set(j.id, j))));
  }

  /** Jobs opened during this visit – a fallback when offline (the service worker also caches them across visits). */
  private readonly recent = new Map<number, Job>();

  get(id: number) { return this.http.get<Job>(`/api/jobs/${id}`).pipe(tap((j) => this.recent.set(j.id, j))); }

  cached(id: number): Job | undefined { return this.recent.get(id); }

  start(job: Job): Observable<SendResult<Job>> {
    return this.outbox.send<Job>({ kind: 'start', label: `Start · ${job.title}`, jobId: job.id, url: `/api/jobs/${job.id}/start`, json: { clientRequestId: newUuid() } });
  }

  complete(job: Job): Observable<SendResult<Job>> {
    return this.outbox.send<Job>({ kind: 'complete', label: `Complete · ${job.title}`, jobId: job.id, url: `/api/jobs/${job.id}/complete`, json: { clientRequestId: newUuid() } });
  }

  fail(job: Job, reason: string): Observable<SendResult<Job>> {
    return this.outbox.send<Job>({ kind: 'fail', label: `Failed · ${job.title}`, jobId: job.id, url: `/api/jobs/${job.id}/fail`, json: { clientRequestId: newUuid(), reason } });
  }

  /** Multipart upload with progress events (useful on slow mobile data). Offline fallback: ReportPage queues it. */
  submitReport(id: number, form: FormData): Observable<HttpEvent<SubmitReportResult>> {
    return this.http.post<SubmitReportResult>(`/api/jobs/${id}/report`, form, { reportProgress: true, observe: 'events' });
  }

  report(id: number) { return this.http.get<JobReport>(`/api/jobs/${id}/report`); }
}
