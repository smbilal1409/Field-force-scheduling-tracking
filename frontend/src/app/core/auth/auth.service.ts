import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { LoginResponse, OFFICE_ROLES, User, UserRole } from '../models/user';

interface Session {
  token: string;
  expiresAtUtc: string;
  user: User;
}

const STORAGE_KEY = 'ff.session';

/**
 * Holds the logged-in session (token + user) in a signal and in localStorage, so a page refresh
 * keeps you logged in. The server is still the real gatekeeper: it checks the token's signature,
 * expiry and role on every request.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private expiryTimer?: ReturnType<typeof setTimeout>;

  private readonly session = signal<Session | null>(this.restore());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isLoggedIn = computed(() => this.session() !== null);
  readonly role = computed(() => this.user()?.role ?? null);

  constructor() {
    this.scheduleExpiry();
  }

  login(email: string, password: string): Observable<User> {
    return this.http.post<LoginResponse>('/api/auth/login', { email, password }).pipe(
      tap((res) => this.save({ token: res.token, expiresAtUtc: res.expiresAtUtc, user: res.user })),
      map((res) => res.user),
    );
  }

  /** Clears the session. With a returnUrl the user comes back to the same page after logging in again. */
  logout(returnUrl?: string): void {
    this.session.set(null);
    localStorage.removeItem(STORAGE_KEY);
    clearTimeout(this.expiryTimer);
    // Privacy on shared devices: drop the service worker's cached API responses (job data) of this user.
    if ('caches' in window) {
      void caches.keys().then((keys) => keys.filter((k) => k.includes(':data:')).forEach((k) => void caches.delete(k)));
    }
    void this.router.navigate(['/login'], { queryParams: returnUrl ? { returnUrl } : {} });
  }

  /** Re-reads the profile from the server (catches accounts deactivated or changed since login). */
  refreshProfile(): Observable<User> {
    return this.http.get<User>('/api/auth/me').pipe(
      tap((user) => {
        const current = this.session();
        if (current) this.save({ ...current, user });
      }),
    );
  }

  hasRole(roles: readonly UserRole[]): boolean {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  /** Where each role starts after login. */
  landingPath(role: UserRole | null = this.role()): string {
    if (role === null) return '/login';
    return OFFICE_ROLES.includes(role) ? '/office/dashboard' : '/field/today';
  }

  private save(session: Session): void {
    this.session.set(session);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    this.scheduleExpiry();
  }

  private restore(): Session | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw) as Session;
      if (!session.token || new Date(session.expiresAtUtc).getTime() <= Date.now()) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return session;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }

  /** Log out automatically the moment the token expires instead of failing on the next click. */
  private scheduleExpiry(): void {
    clearTimeout(this.expiryTimer);
    const session = this.session();
    if (!session) return;
    const ms = new Date(session.expiresAtUtc).getTime() - Date.now();
    // setTimeout overflows above ~24.8 days; tokens last hours, but stay safe
    this.expiryTimer = setTimeout(() => this.logout(this.router.url), Math.min(Math.max(ms, 0), 2_000_000_000));
  }
}
