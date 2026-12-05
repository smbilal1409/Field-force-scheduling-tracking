import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Injectable, inject } from '@angular/core';
import { Job, JobReport, SubmitReportResult } from '../../core/models/job';
import { newUuid } from '../../core/util/uuid';

/**
 * Field worker's calls. Every status change carries a fresh clientRequestId so that if the phone
 * retries (bad signal, lost reply), the server applies it only once. M11 routes these through the
 * offline outbox.
 */
@Injectable({ providedIn: 'root' })
export class FieldJobsApi {
  private readonly http = inject(HttpClient);

  myJobs(date?: string) {
    const params = date ? new HttpParams().set('date', date) : undefined;
    return this.http.get<Job[]>('/api/me/jobs', { params });
  }

  get(id: number) { return this.http.get<Job>(`/api/jobs/${id}`); }

  start(id: number) { return this.http.post<Job>(`/api/jobs/${id}/start`, { clientRequestId: newUuid() }); }
  complete(id: number) { return this.http.post<Job>(`/api/jobs/${id}/complete`, { clientRequestId: newUuid() }); }
  /** Multipart upload with progress events (useful on slow mobile data). */
  submitReport(id: number, form: FormData): Observable<HttpEvent<SubmitReportResult>> {
    return this.http.post<SubmitReportResult>(`/api/jobs/${id}/report`, form, { reportProgress: true, observe: 'events' });
  }

  report(id: number) { return this.http.get<JobReport>(`/api/jobs/${id}/report`); }

  fail(id: number, reason: string) { return this.http.post<Job>(`/api/jobs/${id}/fail`, { clientRequestId: newUuid(), reason }); }
}
