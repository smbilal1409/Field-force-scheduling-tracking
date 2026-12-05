import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Job } from '../../core/models/job';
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
  fail(id: number, reason: string) { return this.http.post<Job>(`/api/jobs/${id}/fail`, { clientRequestId: newUuid(), reason }); }
}
