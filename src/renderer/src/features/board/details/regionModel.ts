import type { PcbPolygon, PcbZone, PcbZoneConnection } from '@core/pcbZones';
import type { Vec2 } from '@core/types';

/** What a region's properties panel shows (brief 158) — pure, so it is tested alone. */

export type RegionTab = 'overview' | 'connection' | 'fill' | 'restrictions';
export const REGION_TABS: Record<'zone' | 'keepout', RegionTab[]> = { zone: ['overview', 'connection', 'fill'], keepout: ['overview', 'restrictions'] };
export const regionTabShown = (kind: 'zone' | 'keepout', asked: RegionTab | null): RegionTab => asked && REGION_TABS[kind].includes(asked) ? asked : REGION_TABS[kind][0];

const ringArea = (ring: Vec2[]) => Math.abs(ring.reduce((sum, [x, y], i) => { const [nx, ny] = ring[(i + 1) % ring.length]; return sum + x * ny - nx * y; }, 0)) / 2;
/** The area a polygon covers: its outline less its cutouts, in mm². */
export const polygonArea = (polygon: PcbPolygon) => Math.max(0, ringArea(polygon.outer) - polygon.holes.reduce((sum, hole) => sum + ringArea(hole), 0));

/** How a pour meets its net's pads, in words, as Altium and KiCad name it. */
export const CONNECTION_INFO: Record<PcbZoneConnection, { label: string; what: string }> = {
  thermal: { label: 'Thermal relief', what: 'Spokes join each pad: easy to solder, the heat stays in the pad.' },
  solid: { label: 'Solid', what: 'The pour flows round the pad: lowest resistance, hardest to solder by hand.' },
  'thermal-tht': { label: 'Relief on through-hole', what: 'Spokes on through-hole pads, surface-mount lands joined solid.' },
  none: { label: 'No connection', what: 'The pour keeps its clearance round every pad; join pads with tracks.' },
};

/** The box a set of polygons lies in, with a margin: what a picture of them is framed to. */
export function polygonsFrame(polygons: PcbPolygon[], margin = .06): [number, number, number, number] {
  const points = polygons.flatMap((polygon) => polygon.outer);
  if (!points.length) return [0, 0, 1, 1];
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const pad = Math.max(x1 - x0, y1 - y0, 1) * margin;
  return [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad];
}

/** A pour's settings that differ from what KiCad would pick, said in a line under its name. */
export function zoneSummary(zone: PcbZone, length: (mm: number) => string): string {
  return [CONNECTION_INFO[zone.connection].label, `clearance ${length(zone.clearance)}`, zone.priority ? `priority ${zone.priority}` : '', zone.smoothing ? `${zone.smoothing === 'fillet' ? 'rounded' : 'chamfered'} corners` : ''].filter(Boolean).join(' · ');
}
