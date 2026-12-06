import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { problemMessage } from '../api/problem';
import { DutyStatus, LocationPing } from '../models/tracking';
import { NotificationService } from '../ui/notification.service';
import { Outbox, isNetworkError } from '../offline/outbox.service';

export type SharingState = 'off' | 'starting' | 'on' | 'denied' | 'unavailable';

const MIN_INTERVAL_MS = 60_000;   // at most one point per minute…
const MIN_DISTANCE_M = 50;        // …unless the worker moved at least 50 m
const FLUSH_EVERY_MS = 30_000;
const MAX_QUEUE = 500;            // cap memory if the phone is offline for a long time

/**
 * Duty + location sharing on the phone.
 *
 * Privacy by design: the GPS is only watched while the worker is ON DUTY. Going off duty stops the
 * watch immediately; the server also refuses points from anyone off duty (403), and if that ever
 * happens this service stops sharing at once. Points are throttled (1/min or 50 m) to save battery
 * and data, queued, and sent in batches. Without a connection they move into the persistent offline Outbox (M11).
 */
@Injectable({ providedIn: 'root' })
export class LocationTracker {
  private readonly http = inject(HttpClient);
  private readonly notify = inject(NotificationService);
  private readonly outbox = inject(Outbox);

  readonly duty = signal<DutyStatus | null>(null);
  readonly sharing = signal<SharingState>('off');
  readonly lastSentAt = signal<Date | null>(null);
  readonly pending = signal(0);
  readonly busy = signal(false);
  readonly isOnDuty = computed(() => this.duty()?.isOnDuty ?? false);

  private watchId: number | null = null;
  private flushTimer?: ReturnType<typeof setInterval>;
  private queue: LocationPing[] = [];
  private lastQueued: { lat: number; lng: number; at: number } | null = null;
  private flushing = false;

  /** Called when the field app opens: resume sharing if the worker is still on duty. */
  async refresh(): Promise<void> {
    try {
      const status = await firstValueFrom(this.http.get<DutyStatus>('/api/me/duty'));
      this.duty.set(status);
      if (status.isOnDuty) this.startWatching();
      else this.stopWatching();
    } catch {
      /* offline or server down: keep the current state */
    }
  }

  async setOnDuty(on: boolean): Promise<void> {
    this.busy.set(true);
    try {
      if (!on) await this.flush(); // send what we have BEFORE going off duty (afterwards the server refuses it)
      const status = await firstValueFrom(this.http.post<DutyStatus>('/api/me/duty', { onDuty: on }));
      this.duty.set(status);
      if (status.isOnDuty) {
        this.startWatching();
        this.notify.success('You are on duty. Your location is shared with the office.');
      } else {
        this.stopWatching();
        this.notify.success('You are off duty. Location sharing has stopped.');
      }
    } catch (e) {
      this.notify.error(problemMessage(e)); // e.g. 409 "You can go on duty between 07:00 and 20:00."
    } finally {
      this.busy.set(false);
    }
  }

  private startWatching(): void {
    if (this.watchId !== null) return;
    if (!('geolocation' in navigator)) {
      this.sharing.set('unavailable');
      return;
    }
    this.sharing.set('starting');
    this.watchId = navigator.geolocation.watchPosition(
      (pos) => this.onPosition(pos),
      (err) => this.sharing.set(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
    this.flushTimer = setInterval(() => void this.flush(), FLUSH_EVERY_MS);
  }

  private stopWatching(): void {
    if (this.watchId !== null) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
    clearInterval(this.flushTimer);
    this.sharing.set('off');
    this.lastQueued = null;
  }

  private onPosition(pos: GeolocationPosition): void {
    this.sharing.set('on');
    const { latitude: lat, longitude: lng, accuracy } = pos.coords;
    const now = Date.now();
    const last = this.lastQueued;
    if (last && now - last.at < MIN_INTERVAL_MS && distanceMetres(last.lat, last.lng, lat, lng) < MIN_DISTANCE_M) return;

    this.lastQueued = { lat, lng, at: now };
    this.queue.push({ latitude: round6(lat), longitude: round6(lng), accuracyM: Math.round(accuracy * 10) / 10, recordedAt: new Date(pos.timestamp).toISOString() });
    if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE);
    this.pending.set(this.queue.length);
    if (!last) void this.flush(); // first point: send straight away so the office sees you
  }

  /** Sends queued points in batches of 100. Keeps them on network errors; stops sharing on 403. */
  async flush(): Promise<void> {
    if (this.flushing || this.queue.length === 0) return;
    this.flushing = true;
    try {
      while (this.queue.length) {
        const batch = this.queue.slice(0, 100);
        await firstValueFrom(this.http.post('/api/locations/pings', { pings: batch }));
        this.queue.splice(0, batch.length);
        this.lastSentAt.set(new Date());
      }
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 403) {
        // the server says we are off duty (e.g. ended automatically at the end of the day)
        this.queue = [];
        this.stopWatching();
        this.duty.update((d) => (d ? { ...d, isOnDuty: false } : d));
        this.notify.error('You are off duty, so location sharing has stopped.');
      }
      else if (isNetworkError(e)) {
        // offline: move the points into the persistent outbox (survives closing the app) and carry on
        const points = this.queue.splice(0);
        for (let i = 0; i < points.length; i += 100) {
          await this.outbox.enqueue({ kind: 'pings', label: `${Math.min(100, points.length - i)} location point(s)`, jobId: null,
            url: '/api/locations/pings', json: { pings: points.slice(i, i + 100) } });
        }
      }
      // other errors (5xx): keep the in-memory queue and try again on the next flush
    } finally {
      this.pending.set(this.queue.length);
      this.flushing = false;
    }
  }
}

/** Great-circle distance (haversine formula). */
export function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
