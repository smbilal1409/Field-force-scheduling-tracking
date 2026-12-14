import { HttpClient } from '@angular/common/http';
import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import * as L from 'leaflet';
import { problemMessage } from '../../../core/api/problem';
import { CurrentPosition, TrailPoint } from '../../../core/models/tracking';
import { createMap, escapeHtml } from '../../../shared/map/map.utils';
import { PageHeader } from '../../../shared/ui/page-header/page-header';

const REFRESH_MS = 15_000;

type PinState = 'working' | 'available' | 'stale' | 'nofix';

/**
 * Live map for the office: where on-duty field staff are now and which job each is on.
 * Polls GET /api/locations/current every 15 s (simple and robust; push via SignalR is a "next month"
 * item). Only people ON DUTY appear – the server never returns anyone else.
 */
@Component({
  selector: 'app-live-map-page',
  imports: [PageHeader, MatButtonModule, MatIconModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header heading="Live map" subtitle="Field staff who are on duty right now, and the job each is working on">
      <span class="updated ff-muted" aria-live="polite">
        @if (error()) { <mat-icon class="warn">sync_problem</mat-icon> {{ error() }} }
        @else if (updatedAt()) { <mat-icon>sync</mat-icon> Updated {{ agoText(updatedAt()!) }} }
      </span>
      <button mat-stroked-button (click)="load()"><mat-icon>refresh</mat-icon> Refresh</button>
    </app-page-header>

    <div class="layout">
      <aside class="ff-card list" aria-label="Staff on duty">
        <header>
          <strong>On duty</strong> <span class="count">{{ positions().length }}</span>
        </header>
        @if (loading() && positions().length === 0) {
          <p class="ff-muted pad">Loading…</p>
        } @else if (positions().length === 0) {
          <div class="empty">
            <mat-icon>location_off</mat-icon>
            <p><strong>Nobody is on duty right now.</strong></p>
            <p class="ff-muted small">Staff appear here only while they are on duty. Off duty, at night and on days off, nobody is tracked.</p>
          </div>
        } @else {
          <ul>
            @for (p of positions(); track p.userId) {
              <li>
                <button class="person" [class.selected]="selected() === p.userId" (click)="select(p)">
                  <span class="dot" [attr.data-state]="state(p)"></span>
                  <span class="text">
                    <strong>{{ p.fullName }}</strong>
                    <span class="small">{{ p.jobTitle ? (p.jobTitle + ' · ' + p.siteName) : 'Available' }}</span>
                    <span class="small ff-muted">{{ p.recordedAt ? 'Seen ' + agoText(p.recordedAt) : 'No location yet' }}</span>
                  </span>
                </button>
              </li>
            }
          </ul>
        }
        <footer class="legend">
          <span><i data-state="working"></i>On a job</span><span><i data-state="available"></i>Available</span><span><i data-state="stale"></i>Not seen &gt; 10 min</span>
        </footer>
      </aside>

      <section class="ff-card map-card">
        <div #map class="map" role="application" aria-label="Map of staff positions"></div>
        @if (selectedName()) {
          <div class="trail-note"><mat-icon>timeline</mat-icon> Today's route of {{ selectedName() }}
            <button mat-icon-button (click)="clearSelection()" aria-label="Hide route"><mat-icon>close</mat-icon></button></div>
        }
      </section>
    </div>
  `,
  styles: `
    .updated { display: inline-flex; align-items: center; gap: 4px; font-size: 14px; }
    .updated mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .warn { color: var(--ff-warn); }
    .layout { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: var(--ff-space-4); height: calc(100dvh - 210px); min-height: 480px; }
    @media (max-width: 959.98px) { .layout { grid-template-columns: 1fr; height: auto; } .map { height: 60vh !important; } }
    .list { padding: 0; display: flex; flex-direction: column; overflow: hidden; }
    .list header { display: flex; align-items: center; gap: 8px; padding: var(--ff-space-4); border-bottom: 1px solid var(--ff-border); }
    .count { padding: 0 8px; border-radius: 10px; background: var(--ff-primary-soft); color: var(--ff-primary-ink); font-weight: 600; font-size: 13px; }
    .list ul { list-style: none; margin: 0; padding: var(--ff-space-2); overflow: auto; flex: 1; }
    .person { display: flex; gap: var(--ff-space-3); width: 100%; padding: var(--ff-space-3); border: 0; border-radius: var(--ff-radius-control); background: none; text-align: left; font: inherit; color: inherit; cursor: pointer; }
    .person:hover { background: var(--ff-surface-hover); }
    .person.selected { background: var(--ff-primary-soft); }
    .text { display: flex; flex-direction: column; line-height: 1.35; min-width: 0; }
    .small { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dot, .legend i { flex: 0 0 12px; width: 12px; height: 12px; border-radius: 50%; margin-top: 5px; display: inline-block; }
    [data-state=working] { background: var(--ff-status-started); }
    [data-state=available] { background: var(--ff-status-assigned); }
    [data-state=stale], [data-state=nofix] { background: var(--ff-status-created); }
    .legend { display: flex; flex-wrap: wrap; gap: 6px 14px; padding: var(--ff-space-3) var(--ff-space-4); border-top: 1px solid var(--ff-border); font-size: 12px; color: var(--ff-text-muted); }
    .legend span { display: inline-flex; align-items: center; gap: 6px; } .legend i { margin: 0; }
    .empty { padding: var(--ff-space-5); text-align: center; display: grid; justify-items: center; gap: 4px; }
    .empty mat-icon { font-size: 40px; width: 40px; height: 40px; color: var(--ff-text-muted); }
    .empty p { margin: 0; }
    .empty .small { white-space: normal; max-width: 260px; }
    .pad { padding: var(--ff-space-4); }
    .map-card { position: relative; padding: 0; overflow: hidden; }
    .map { height: 100%; width: 100%; }
    .trail-note { position: absolute; top: 12px; left: 56px; z-index: 500; display: flex; align-items: center; gap: 6px; padding: 2px 4px 2px 12px; border: 1px solid var(--ff-border);
                  background: var(--ff-surface); border-radius: 999px; box-shadow: var(--ff-shadow-pop); font-size: 14px; font-weight: 500; }
  `,
})
export class LiveMapPage implements AfterViewInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly mapEl = viewChild.required<ElementRef<HTMLElement>>('map');

  protected readonly positions = signal<CurrentPosition[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly updatedAt = signal<string | null>(null);
  protected readonly selected = signal<number | null>(null);
  protected readonly now = signal(Date.now());
  protected readonly selectedName = computed(() => this.positions().find((p) => p.userId === this.selected())?.fullName ?? null);

  private map?: L.Map;
  private markers = new Map<number, L.Marker>();
  private trail?: L.Polyline;
  private timer?: ReturnType<typeof setInterval>;
  private clock?: ReturnType<typeof setInterval>;
  private fitted = false;

  ngAfterViewInit(): void {
    this.map = createMap(this.mapEl().nativeElement);
    setTimeout(() => this.map?.invalidateSize(), 200);
    this.load();
    this.timer = setInterval(() => this.load(), REFRESH_MS);
    this.clock = setInterval(() => this.now.set(Date.now()), 5_000); // keeps "seen 2 min ago" fresh
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
    clearInterval(this.clock);
    this.map?.remove();
  }

  load(): void {
    this.http.get<CurrentPosition[]>('/api/locations/current').subscribe({
      next: (list) => {
        this.positions.set(list);
        this.error.set(null);
        this.updatedAt.set(new Date().toISOString());
        this.loading.set(false);
        this.render(list);
        if (this.selected() !== null && !list.some((p) => p.userId === this.selected())) this.clearSelection(); // went off duty
      },
      error: (e) => { this.error.set(problemMessage(e)); this.loading.set(false); }, // keep the last known positions
    });
  }

  protected state(p: CurrentPosition): PinState {
    if (p.latitude === null) return 'nofix';
    if (p.isStale) return 'stale';
    return p.jobStatus === 'Started' ? 'working' : 'available';
  }

  protected agoText(iso: string): string {
    const s = Math.max(0, Math.round((this.now() - new Date(iso).getTime()) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min ago`;
  }

  protected select(p: CurrentPosition): void {
    this.selected.set(p.userId);
    const m = this.markers.get(p.userId);
    if (m) { this.map?.setView(m.getLatLng(), Math.max(this.map.getZoom(), 14)); m.openPopup(); }
    this.http.get<TrailPoint[]>(`/api/locations/${p.userId}/trail`).subscribe((points) => {
      this.trail?.remove();
      if (points.length > 1 && this.map) {
        this.trail = L.polyline(points.map((t) => [t.latitude, t.longitude] as L.LatLngTuple), { color: 'var(--ff-primary)', weight: 4, opacity: 0.7, dashArray: '6 6' }).addTo(this.map);
      }
    });
  }

  protected clearSelection(): void {
    this.selected.set(null);
    this.trail?.remove();
    this.trail = undefined;
  }

  /** Updates markers in place (no flicker): move existing ones, add new ones, remove people who left duty. */
  private render(list: CurrentPosition[]): void {
    if (!this.map) return;
    const seen = new Set<number>();
    for (const p of list) {
      if (p.latitude === null || p.longitude === null) continue;
      seen.add(p.userId);
      const icon = L.divIcon({
        className: 'ff-pin-wrap',
        html: `<span class="ff-staff-pin" data-state="${this.state(p)}">${escapeHtml(initials(p.fullName))}</span>`,
        iconSize: [40, 40], iconAnchor: [20, 20], popupAnchor: [0, -20],
      });
      const popup = `<strong>${escapeHtml(p.fullName)}</strong><br>${p.jobTitle ? `${escapeHtml(p.jobTitle)} · ${escapeHtml(p.siteName ?? '')}` : 'Available'}`
        + `<br><span style="color:var(--ff-text-muted)">Seen ${this.agoText(p.recordedAt!)}${p.accuracyM ? ` · ±${Math.round(p.accuracyM)} m` : ''}</span>`;
      const existing = this.markers.get(p.userId);
      if (existing) {
        existing.setLatLng([p.latitude, p.longitude]).setIcon(icon).setPopupContent(popup);
      } else {
        this.markers.set(p.userId, L.marker([p.latitude, p.longitude], { icon, title: p.fullName }).bindPopup(popup).addTo(this.map));
      }
    }
    for (const [id, marker] of this.markers) {
      if (!seen.has(id)) { marker.remove(); this.markers.delete(id); }
    }
    if (!this.fitted && this.markers.size) {
      this.fitted = true; // fit once; afterwards keep the planner's own zoom and position
      const pts = [...this.markers.values()].map((m) => m.getLatLng());
      if (pts.length === 1) this.map.setView(pts[0]!, 14);
      else this.map.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 15 });
    }
  }
}

function initials(name: string): string {
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}
