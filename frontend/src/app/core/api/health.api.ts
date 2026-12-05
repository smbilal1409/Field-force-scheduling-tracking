import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { HealthResponse } from '../models/health';

/** Calls GET /api/health. Relative URL: the dev proxy (proxy.conf.json) or nginx forwards it to the API. */
@Injectable({ providedIn: 'root' })
export class HealthApi {
  private readonly http = inject(HttpClient);

  get() {
    return this.http.get<HealthResponse>('/api/health');
  }
}
