import * as L from 'leaflet';

/** Where maps open when there is nothing to show yet (Lahore city centre). */
export const DEFAULT_CENTER: L.LatLngTuple = [31.5204, 74.3587];
export const DEFAULT_ZOOM = 12;

/**
 * A Leaflet map with OpenStreetMap tiles: free, no API key, works the same on every machine.
 * (OSM's tile usage policy is fine for a demo; production would use a paid tile provider.)
 */
export function createMap(element: HTMLElement, options: L.MapOptions = {}): L.Map {
  const map = L.map(element, { center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM, zoomControl: true, ...options });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  return map;
}

/**
 * A map pin drawn with HTML/CSS (styles in styles.scss, class "ff-pin").
 * Using a divIcon avoids Leaflet's default PNG marker, whose image paths break with bundlers.
 */
export function pinIcon(color = 'var(--ff-primary)', label = ''): L.DivIcon {
  return L.divIcon({
    className: 'ff-pin-wrap',
    html: `<span class="ff-pin" style="--pin:${color}"><span class="ff-pin__label">${escapeHtml(label)}</span></span>`,
    iconSize: [30, 40],
    iconAnchor: [15, 38],   // the tip of the pin is the exact location
    popupAnchor: [0, -34],
  });
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
