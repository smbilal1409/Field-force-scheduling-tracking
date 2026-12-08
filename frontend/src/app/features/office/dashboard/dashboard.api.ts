import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { DashboardSummary } from '../../../core/models/dashboard';

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);

  /** Figures counted by MySQL on the server (GET /api/dashboard/summary). */
  summary() { return this.http.get<DashboardSummary>('/api/dashboard/summary'); }
}
