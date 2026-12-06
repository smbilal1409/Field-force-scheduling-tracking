import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, from } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { newUuid } from '../util/uuid';
import { idb } from './idb';

export type OutboxKind = 'start' | 'complete' | 'fail' | 'report' | 'pings';

/** A form part: a text field or a file (Blob) – how a multipart report is stored while waiting. */
export type FormPart = { name: string; value: string } | { name: string; blob: Blob; fileName: string };

export interface OutboxItem {
  id: string;
  userId: number;            // only the user who created it may send it
  kind: OutboxKind;
  label: string;             // human text for the sync sheet, e.g. "Start · UPS battery replacement"
  jobId: number | null;
  url: string;
  json?: unknown;            // body for JSON requests
  form?: FormPart[];         // body for multipart requests (report)
  createdAt: number;
  attempts: number;
  status: 'pending' | 'rejected';
  lastError?: string;
}

export interface SendResult<T> {
  queued: boolean;           // true = no connection; stored on the phone, will be sent later
  result?: T;
}

const RETRY_EVERY_MS = 30_000;

/**
 * Offline outbox. Field staff lose signal – that is normal, not an edge case.
 *
 *  - `send()` tries the request now. If there is NO CONNECTION (status 0) it stores the request in
 *    IndexedDB and reports `queued: true`; the UI tells the worker it will be sent later.
 *  - The queue is replayed in creation order (FIFO) when the browser comes back online, every 30 s,
 *    and when the app starts.
 *  - Every request already carries a client id (clientRequestId / clientSubmissionId / recordedAt),
 *    and the server ignores duplicates, so replaying is always safe – even if the first attempt
 *    actually reached the server and only the reply was lost.
 *  - A 4xx answer (e.g. the planner reassigned the job meanwhile) can never succeed by retrying:
 *    the item is marked REJECTED and shown to the worker instead of blocking the queue forever.
 */
@Injectable({ providedIn: 'root' })
export class Outbox {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly zone = inject(NgZone);

  readonly items = signal<OutboxItem[]>([]);
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly syncing = signal(false);
  readonly pending = computed(() => this.items().filter((i) => i.status === 'pending'));
  readonly rejected = computed(() => this.items().filter((i) => i.status === 'rejected'));

  private started = false;

  /** Call once (field shell). Loads the stored queue and starts listening for connectivity. */
  start(): void {
    if (this.started) return;
    this.started = true;
    window.addEventListener('online', () => { this.online.set(true); void this.flush(); });
    window.addEventListener('offline', () => this.online.set(false));
    this.zone.runOutsideAngular(() => setInterval(() => this.zone.run(() => void this.flush()), RETRY_EVERY_MS));
    void this.reload().then(() => this.flush());
  }

  /** Try now; if the network is unavailable, keep it for later. Other errors are thrown to the caller. */
  send<T>(item: Omit<OutboxItem, 'id' | 'userId' | 'createdAt' | 'attempts' | 'status'>): Observable<SendResult<T>> {
    return from(this.trySend<T>(item));
  }

  private async trySend<T>(draft: Omit<OutboxItem, 'id' | 'userId' | 'createdAt' | 'attempts' | 'status'>): Promise<SendResult<T>> {
    const item: OutboxItem = { ...draft, id: newUuid(), userId: this.auth.user()?.id ?? 0, createdAt: Date.now(), attempts: 0, status: 'pending' };
    // Something older is still waiting: queue behind it so the server sees actions in the right order.
    if (this.pending().some((p) => p.userId === item.userId)) {
      await this.store(item);
      void this.flush();
      return { queued: true };
    }
    try {
      return { queued: false, result: await this.request<T>(item) };
    } catch (e) {
      if (isNetworkError(e)) {
        await this.store(item);
        return { queued: true };
      }
      throw e;
    }
  }

  /** Store directly (the caller already tried and hit a network error). */
  async enqueue(draft: Omit<OutboxItem, 'id' | 'userId' | 'createdAt' | 'attempts' | 'status'>): Promise<void> {
    await this.store({ ...draft, id: newUuid(), userId: this.auth.user()?.id ?? 0, createdAt: Date.now(), attempts: 0, status: 'pending' });
  }

  /** Replays pending items of the current user, oldest first. Stops at the first network failure. */
  async flush(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (this.syncing() || !userId || !navigator.onLine) return;
    const queue = this.pending().filter((i) => i.userId === userId);
    if (queue.length === 0) return;

    this.syncing.set(true);
    try {
      for (const item of queue) {
        try {
          await this.request(item);
          await idb.delete(item.id);
        } catch (e) {
          if (isNetworkError(e) || isRetryable(e)) {
            await idb.put({ ...item, attempts: item.attempts + 1, lastError: 'Waiting for a connection' });
            break; // keep the order: do not send later items before this one
          }
          if (e instanceof HttpErrorResponse && e.status === 401) break; // logged out: keep everything for later
          await idb.put({ ...item, attempts: item.attempts + 1, status: 'rejected', lastError: describe(e) });
        }
      }
    } finally {
      await this.reload();
      this.syncing.set(false);
    }
  }

  async discard(id: string): Promise<void> {
    await idb.delete(id);
    await this.reload();
  }

  async retry(id: string): Promise<void> {
    const item = this.items().find((i) => i.id === id);
    if (!item) return;
    await idb.put({ ...item, status: 'pending', lastError: undefined, createdAt: Date.now() });
    await this.reload();
    await this.flush();
  }

  /** Is there unsent work for this job? (The job page shows a "waiting to sync" banner.) */
  pendingFor(jobId: number): OutboxItem[] {
    return this.items().filter((i) => i.jobId === jobId);
  }

  private async store(item: OutboxItem): Promise<void> {
    await idb.put(item);
    await this.reload();
  }

  private async reload(): Promise<void> {
    try {
      this.items.set(await idb.all<OutboxItem>());
    } catch {
      this.items.set([]); // IndexedDB unavailable (e.g. private mode in some browsers)
    }
  }

  private request<T>(item: OutboxItem): Promise<T> {
    let body: unknown = item.json ?? {};
    if (item.form) {
      const fd = new FormData();
      for (const part of item.form) {
        if ('blob' in part) fd.append(part.name, part.blob, part.fileName);
        else fd.append(part.name, part.value);
      }
      body = fd;
    }
    return firstValueFrom(this.http.post<T>(item.url, body));
  }
}

/**
 * "Could not reach the API": status 0 = no HTTP answer at all (offline, DNS failure), or 502/503/504 =
 * the reverse proxy (nginx) is up but the API behind it is not. Both mean "try again later".
 */
export function isNetworkError(e: unknown): boolean {
  return e instanceof HttpErrorResponse && [0, 502, 503, 504].includes(e.status);
}

/** Server-side or gateway problems that may well succeed later. */
function isRetryable(e: unknown): boolean {
  return e instanceof HttpErrorResponse && (e.status >= 500 || e.status === 408 || e.status === 429);
}

function describe(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    const body = e.error as { detail?: string; title?: string } | null;
    return body?.detail ?? body?.title ?? `Refused by the server (${e.status})`;
  }
  return 'Could not be sent';
}
