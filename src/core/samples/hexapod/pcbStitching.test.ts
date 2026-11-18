import { expect, it } from 'vitest';
import { pointInPcbPolygon, type PcbPolygon } from '../../pcbZoneGeometry';
import type { Vec2 } from '../../types';
import stitching from './pcbStitching.json';
import fill from './pcbZonesFill.json';

it('joins every ground stitching via to both ground pours with no gap round it, as KiCad fills a pour round a via of its net (brief 168)', () => {
  // The stitching vias are stored by their centres; their size is the stitching's.
  const { diameter } = stitching.stitching, vias = (stitching.vias as unknown as Vec2[]).map((at) => ({ at, diameter }));
  const grounds = (fill.zones as unknown as { zoneId: string; polygons: PcbPolygon[] }[]).filter((zone) => zone.zoneId === 'ZGND' || zone.zoneId === 'ZGNDT');
  expect(vias.length).toBeGreaterThan(100);
  expect(grounds).toHaveLength(2);
  // Copper all round each via, just outside its land: the pour reaches it solidly, without a clearance ring or thermal spokes.
  for (const zone of grounds) for (const via of vias) {
    const ring = Array.from({ length: 12 }, (_, k): Vec2 => [via.at[0] + (via.diameter / 2 + .15) * Math.cos(k * Math.PI / 6), via.at[1] + (via.diameter / 2 + .15) * Math.sin(k * Math.PI / 6)]);
    expect(ring.every((point) => zone.polygons.some((polygon) => pointInPcbPolygon(point, polygon))), `${zone.zoneId} at ${via.at}`).toBe(true);
  }
});
