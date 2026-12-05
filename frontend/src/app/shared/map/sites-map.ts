import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, input, output, viewChild } from '@angular/core';
import * as L from 'leaflet';
import { createMap, escapeHtml, pinIcon } from './map.utils';

export interface MapSite {
  id: number;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  inactive?: boolean;
}

/** Read-only map of many sites; zooms to fit them all. Clicking a pin emits the site id. */
@Component({
  selector: 'app-sites-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #map class="map" [style.height]="height()" role="region" aria-label="Map of sites"></div>`,
  styles: `.map { width: 100%; border: 1px solid var(--ff-border); border-radius: var(--ff-radius-control); }`,
})
export class SitesMap implements AfterViewInit, OnDestroy {
  readonly sites = input<MapSite[]>([]);
  readonly height = input('360px');
  readonly siteClick = output<number>();

  private readonly mapEl = viewChild.required<ElementRef<HTMLElement>>('map');
  private map?: L.Map;
  private layer = L.layerGroup();

  constructor() {
    effect(() => this.render(this.sites()));
  }

  ngAfterViewInit(): void {
    this.map = createMap(this.mapEl().nativeElement);
    this.layer.addTo(this.map);
    this.render(this.sites());
    // The container may not have its final size yet (it appears inside a loading wrapper or dialog):
    // re-measure, then fit the pins again so the view is correct.
    setTimeout(() => {
      this.map?.invalidateSize();
      this.fit(this.sites());
    }, 200);
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  private render(sites: MapSite[]): void {
    if (!this.map) return;
    this.layer.clearLayers();
    for (const s of sites) {
      const color = s.inactive ? 'var(--ff-status-created)' : 'var(--ff-primary)';
      L.marker([s.lat, s.lng], { icon: pinIcon(color), title: s.title })
        .bindPopup(`<strong>${escapeHtml(s.title)}</strong>${s.subtitle ? `<br>${escapeHtml(s.subtitle)}` : ''}`)
        .on('click', () => this.siteClick.emit(s.id))
        .addTo(this.layer);
    }
    this.fit(sites);
  }

  private fit(sites: MapSite[]): void {
    if (!this.map) return;
    if (sites.length === 1) this.map.setView([sites[0]!.lat, sites[0]!.lng], 15);
    else if (sites.length > 1) this.map.fitBounds(L.latLngBounds(sites.map((s) => [s.lat, s.lng] as L.LatLngTuple)), { padding: [32, 32], maxZoom: 15 });
  }
}
