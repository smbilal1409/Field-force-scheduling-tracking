import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { PagedResult } from '../../../core/models/paged';
import { User, UserRole } from '../../../core/models/user';

export interface UserQuery {
  role?: UserRole | null;
  active?: boolean | null;
  search?: string | null;
  page: number;
  pageSize: number;
}

export interface CreateUserRequest {
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
  phone: string | null;
}

export interface UpdateUserRequest {
  fullName: string;
  email: string;
  role: UserRole;
  phone: string | null;
  newPassword: string | null;
}

/** All HTTP calls for staff/users. Components never use HttpClient directly. */
@Injectable({ providedIn: 'root' })
export class StaffApi {
  private readonly http = inject(HttpClient);

  list(q: UserQuery) {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.role) params = params.set('role', q.role);
    if (q.active !== null && q.active !== undefined) params = params.set('active', q.active);
    if (q.search) params = params.set('search', q.search);
    return this.http.get<PagedResult<User>>('/api/users', { params });
  }

  create(body: CreateUserRequest) {
    return this.http.post<User>('/api/users', body);
  }

  update(id: number, body: UpdateUserRequest) {
    return this.http.put<User>(`/api/users/${id}`, body);
  }

  setActive(id: number, isActive: boolean) {
    return this.http.patch<User>(`/api/users/${id}/active`, { isActive });
  }

  /** Only works while nothing refers to the user; otherwise 409 "deactivate instead". */
  delete(id: number) {
    return this.http.delete<void>(`/api/users/${id}`);
  }
}
