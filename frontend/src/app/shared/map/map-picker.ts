import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, input, output, signal, viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import * as L from 'leaflet';
import { createMap, pinIcon } from './map.utils';

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Click the map (or drag the pin) to choose a location. Emits rounded coordinates.
 * "Use my location" asks the browser for GPS – handy when creating a site while standing on it.
 */
@Component({
  selector: 'app-map-picker',
  imports: [MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="picker">
      <div #map class="picker__map" role="application" aria-label="Map: click to place the site pin"></div>
      <div class="picker__bar">
        <span class="ff-muted hint">
          @if (value()) { <mat-icon>place</mat-icon> Drag the pin or click elsewhere to adjust. }
          @else { <mat-icon>touch_app</mat-icon> Click the map to place the pin. }
        </span>
        <button mat-stroked-button type="button" (click)="useMyLocation()" [disabled]="locating()">
          <mat-icon>my_location</mat-icon> {{ locating() ? 'Locating…' : 'Use my location' }}
        </button>
      </div>
      @if (geoError()) { <p class="geo-error" role="alert">{{ geoError() }}</p> }
    </div>
  `,
  styles: `
    .picker__map { height: 260px; border: 1px solid var(--ff-border); border-radius: var(--ff-radius-control); }
    .picker__bar { display: flex; align-items: center; justify-content: space-between; gap: var(--ff-space-2); margin-top: var(--ff-space-2); flex-wrap: wrap; }
    .hint { display: flex; align-items: center; gap: 4px; font-size: 14px; }
    .hint mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .geo-error { margin: var(--ff-space-1) 0 0; color: var(--ff-warn); font-size: 14px; }
  `,
})
export class MapPicker implements AfterViewInit, OnDestroy {
  /** Current position (null = not chosen yet). */
  readonly value = input<LatLng | null>(null);
  readonly picked = output<LatLng>();

  protected readonly locating = signal(false);
  protected readonly geoError = signal<string | null>(null);

  private readonly mapEl = viewChild.required<ElementRef<HTMLElement>>('map');
  private map?: L.Map;
  private marker?: L.Marker;

  constructor() {
    // keep the pin in sync when the parent changes the value (e.g. typing coordinates)
    effect(() => {
      const v = this.value();
      if (this.map && v) this.placeMarker(v, false);
    });
  }

  ngAfterViewInit(): void {
    this.map = createMap(this.mapEl().nativeElement);
    const v = this.value();
    if (v) {
      this.placeMarker(v, false);
      this.map.setView([v.lat, v.lng], 16);
    }
    this.map.on('click', (e: L.LeafletMouseEvent) => this.choose({ lat: e.latlng.lat, lng: e.latlng.lng }));
    // the map is created inside an opening dialog: re-measure once the dialog has its final size,
    // then centre on the pin again
    setTimeout(() => {
      this.map?.invalidateSize();
      const current = this.value();
      if (current) this.map?.setView([current.lat, current.lng], 16);
    }, 250);
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  protected useMyLocation(): void {
    this.geoError.set(null);
    if (!('geolocation' in navigator)) {
      this.geoError.set('This browser cannot share its location.');
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.locating.set(false);
        const v = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        this.choose(v);
        this.map?.setView([v.lat, v.lng], 17);
      },
      (err) => {
        this.locating.set(false);
        this.geoError.set(err.code === err.PERMISSION_DENIED
          ? 'Location permission was denied. Click the map instead.'
          : 'Could not get your location. Click the map instead.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  private choose(v: LatLng): void {
    const rounded = { lat: round6(v.lat), lng: round6(v.lng) };
    this.placeMarker(rounded, true);
    this.picked.emit(rounded);
  }

  private placeMarker(v: LatLng, pan: boolean): void {
    if (!this.map) return;
    if (!this.marker) {
      this.marker = L.marker([v.lat, v.lng], { draggable: true, icon: pinIcon() }).addTo(this.map);
      this.marker.on('dragend', () => {
        const p = this.marker!.getLatLng();
        this.choose({ lat: p.lat, lng: p.lng });
      });
    } else {
      this.marker.setLatLng([v.lat, v.lng]);
    }
    if (pan) this.map.panTo([v.lat, v.lng]);
  }
}

/** Same precision as the DECIMAL(9,6) column. */
function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
