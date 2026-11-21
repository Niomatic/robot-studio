import { BufferGeometry, Float32BufferAttribute } from 'three';
import { expect, it, vi } from 'vitest';
import type { Topology } from '@core/solid';
import type { Vec3 } from '@core/types';
import type { SolidGeometry } from '@/three/solidMesh';
import { snapSurfacePoint } from './snapSurfacePoint';

vi.mock('@/state/api', () => ({ client: { onStatus: () => () => undefined } }));

function plate(tilted = false) {
  const points: number[] = [];
  for (const [x0, y0, x1, y1] of [[0, 0, 1.8, 4], [2.2, 0, 4, 4], [1.8, 0, 2.2, 1.8], [1.8, 2.2, 2.2, 4]]) {
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) points.push(x, y, tilted ? y + 3 : 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  const count = points.length / 3;
  geometry.setIndex(Array.from({ length: count }, (_, i) => i));
  const mesh: SolidGeometry = { hash: 'test', faces: { geometry, material: 'metal' }, edges: new BufferGeometry() };
  const topology: Topology = { faces: [{ kind: 'plane', center: [0, 0, 3], axis: [0, 0, 1], area_mm2: 15.84 }],
    faceRanges: [[0, count]], indices: count, edgeRanges: [], edges: [] };
  return { mesh, topology };
}

it('snaps the indicated face in its own plane, including across triangulation boundaries', () => {
  const { mesh, topology } = plate();
  expect(snapSurfacePoint([.76, 1.86, 3], 1, topology, mesh, 1)).toEqual([1, 2, 3]);
  const tilted = plate(true);
  const [x, y, z] = snapSurfacePoint([.76, 1.86, 4.86], 1, tilted.topology, tilted.mesh, .1);
  expect(x).toBe(.8);
  expect(z - y).toBeCloseTo(3, 6);
  expect((y + z) / Math.SQRT2 / .1).toBeCloseTo(Math.round((y + z) / Math.SQRT2 / .1), 5);
});

it('keeps the actual cursor position if a nearby grid point crosses a cutout or snap is off', () => {
  const { mesh, topology } = plate();
  const at: Vec3 = [1.79, 2.03, 3];
  expect(snapSurfacePoint(at, 0, topology, mesh, 1)).toBe(at);
  expect(snapSurfacePoint(at, 0, topology, mesh, 0)).toBe(at);
  topology.faces[0].kind = 'cylinder';
  expect(snapSurfacePoint(at, 0, topology, mesh, .1)).toBe(at);
});
