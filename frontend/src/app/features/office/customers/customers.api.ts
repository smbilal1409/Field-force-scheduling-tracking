import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Customer, SaveCustomerRequest, SaveSiteRequest, Site } from '../../../core/models/customer';
import { PagedResult } from '../../../core/models/paged';

export interface ListQuery {
  search?: string | null;
  active?: boolean | null;
  customerId?: number | null;
  page?: number;
  pageSize?: number;
}

function toParams(q: ListQuery): HttpParams {
  let p = new HttpParams();
  for (const [key, value] of Object.entries(q)) {
    if (value !== null && value !== undefined && value !== '') p = p.set(key, String(value));
  }
  return p;
}

/** HTTP calls for customers and their sites. */
@Injectable({ providedIn: 'root' })
export class CustomersApi {
  private readonly http = inject(HttpClient);

  list(q: ListQuery) { return this.http.get<PagedResult<Customer>>('/api/customers', { params: toParams(q) }); }
  get(id: number) { return this.http.get<Customer>(`/api/customers/${id}`); }
  sites(id: number) { return this.http.get<PagedResult<Site>>(`/api/customers/${id}/sites`); }
  create(body: SaveCustomerRequest) { return this.http.post<Customer>('/api/customers', body); }
  update(id: number, body: SaveCustomerRequest) { return this.http.put<Customer>(`/api/customers/${id}`, body); }
  setActive(id: number, isActive: boolean) { return this.http.patch<Customer>(`/api/customers/${id}/active`, { isActive }); }
  delete(id: number) { return this.http.delete<void>(`/api/customers/${id}`); }
}

@Injectable({ providedIn: 'root' })
export class SitesApi {
  private readonly http = inject(HttpClient);

  list(q: ListQuery) { return this.http.get<PagedResult<Site>>('/api/sites', { params: toParams(q) }); }
  create(body: SaveSiteRequest) { return this.http.post<Site>('/api/sites', body); }
  update(id: number, body: SaveSiteRequest) { return this.http.put<Site>(`/api/sites/${id}`, body); }
  setActive(id: number, isActive: boolean) { return this.http.patch<Site>(`/api/sites/${id}/active`, { isActive }); }
  delete(id: number) { return this.http.delete<void>(`/api/sites/${id}`); }
}
