import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Job, JobHistoryEntry, JobQuery, JobReport, SaveJobRequest } from '../../../core/models/job';
import { PagedResult } from '../../../core/models/paged';

@Injectable({ providedIn: 'root' })
export class JobsApi {
  private readonly http = inject(HttpClient);

  list(q: JobQuery) {
    let p = new HttpParams();
    for (const [key, value] of Object.entries(q)) {
      if (Array.isArray(value)) value.forEach((v) => (p = p.append(key, v))); // status=Created&status=Assigned
      else if (value !== null && value !== undefined && value !== '') p = p.set(key, String(value));
    }
    return this.http.get<PagedResult<Job>>('/api/jobs', { params: p });
  }

  get(id: number) { return this.http.get<Job>(`/api/jobs/${id}`); }
  report(id: number) { return this.http.get<JobReport>(`/api/jobs/${id}/report`); }
  history(id: number) { return this.http.get<JobHistoryEntry[]>(`/api/jobs/${id}/history`); }
  create(body: SaveJobRequest & { assignedUserId: number | null }) { return this.http.post<Job>('/api/jobs', body); }
  update(id: number, body: SaveJobRequest & { rowVersion: number }) { return this.http.put<Job>(`/api/jobs/${id}`, body); }
  assign(id: number, userId: number, rowVersion: number) { return this.http.post<Job>(`/api/jobs/${id}/assign`, { userId, rowVersion }); }
  unassign(id: number, rowVersion: number) { return this.http.post<Job>(`/api/jobs/${id}/unassign`, { rowVersion }); }
  delete(id: number, rowVersion: number) { return this.http.delete<void>(`/api/jobs/${id}`, { params: { rowVersion } }); }
}
