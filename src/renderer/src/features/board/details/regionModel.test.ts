import { expect, it } from 'vitest';
import { CONNECTION_INFO, polygonArea, polygonsFrame, regionTabShown, zoneSummary } from './regionModel';
import { PCB_ZONE_CONNECTIONS, PCB_ZONE_DEFAULTS, type PcbZone } from '@core/pcbZones';

it('measures a region less its cutouts, frames it, and names its settings (brief 158)', () => {
  const polygon = { outer: [[0, 0], [10, 0], [10, 10], [0, 10]] as [number, number][], holes: [[[2, 2], [4, 2], [4, 4], [2, 4]]] as [number, number][][] };
  expect(polygonArea(polygon)).toBeCloseTo(96);
  const [x, y, w, h] = polygonsFrame([polygon]);
  expect(x).toBeLessThan(0); expect(y).toBeLessThan(0); expect(w).toBeGreaterThan(10); expect(h).toBeGreaterThan(10);
  expect(regionTabShown('keepout', 'connection')).toBe('overview');
  expect(regionTabShown('zone', 'fill')).toBe('fill');
  for (const connection of PCB_ZONE_CONNECTIONS) expect(CONNECTION_INFO[connection].label).toBeTruthy();
  const zone = { id: 'Z1', name: 'GND', netId: 'N1', layer: 'top', polygon, ...PCB_ZONE_DEFAULTS, priority: 2, smoothing: 'fillet' } as PcbZone;
  expect(zoneSummary(zone, (mm) => `${mm} mm`)).toBe('Thermal relief · clearance 0.2 mm · priority 2 · rounded corners');
});
