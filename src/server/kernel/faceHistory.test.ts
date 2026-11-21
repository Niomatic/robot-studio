import { describe, expect, it } from 'vitest';
import { hexapodParts, PART } from '@core/samples/hexapod/parts';
import { normalizeFeatures, type Feature } from '@core/solid';
import { localKernel } from './Kernel';

const snapshot = (features: Feature[]) => localKernel.snapshot(normalizeFeatures(features), {}, true);

describe('editor snapshot face history', () => {
  it('preserves the nested source through rotations, translations, and a later blind hole', async () => {
    const features: Feature[] = [
      { op: 'body', features: [{ op: 'box', size: [20, 12, 8] }, { op: 'rotate', angle: 90 }, { op: 'translate', by: [2, 0, 0] }] },
      { op: 'hole', at: [2, 0, 4], diameter: 4, depth: 2 },
    ];
    const { topology } = await snapshot(features);
    const walls = topology.faces.map((face, i) => ({ face, owners: topology.faceOwners![i], edges: topology.faceEdges![i] }));
    expect(walls.filter(({ face }) => face.hole || face.center[2] === 2)).toHaveLength(2);
    for (const { face, owners, edges } of walls) {
      expect(owners).toEqual(face.hole || face.center[2] === 2 ? [[1]] : [[0, 0], [0, 1], [0, 2]]);
      expect(edges.length).toBeGreaterThan(0);
    }
    const wall = walls.find(({ face }) => face.hole)!;
    expect(wall.edges.filter((i) => topology.edges[i].kind === 'circle')).toHaveLength(2);
  });

  it('resolves each drill wall and each surviving box of the actual Tibia', async () => {
    const features = hexapodParts().find((part) => part.id === PART.tibia)!.features;
    const { topology, derived } = await snapshot(features);
    expect(derived.volume_mm3).toBeCloseTo((await localKernel.build(features, {})).derived.volume_mm3, 3);
    for (const [i, feature] of features.entries()) {
      const owned = topology.faces.filter((_, j) => topology.faceOwners![j].some((path) => path.length === 1 && path[0] === i));
      expect(owned.length, `Tibia feature ${i + 1} (${feature.op})`).toBeGreaterThan(0);
      if (feature.op === 'hole') {
        expect(owned.every((f) => f.hole && Math.abs(f.radius! * 2 - feature.diameter) < 0.01)).toBe(true);
        expect(owned.every((f) => Math.abs(f.center[0] - feature.at[0]) < 0.01)).toBe(true);
      }
    }
  });

  it('retains both contributors of a unified face, and none for a fully consumed feature', async () => {
    const { topology } = await snapshot([
      { op: 'box', size: [10, 8, 4] }, { op: 'box', size: [10, 8, 4], center: [10, 0, 0] },
      { op: 'sphere', radius: 1 },
    ]);
    const top = topology.faces.findIndex((f) => f.axis[2] === 1);
    expect(topology.faceOwners![top]).toEqual([[0], [1]]);
    expect(topology.faceOwners!.flat()).not.toContainEqual([2]);
  });

  it.each(['fillet', 'chamfer'] as const)('attributes the new %s surface while its trimmed neighbors retain their owner', async (op) => {
    const feature: Feature = op === 'fillet' ? { op, radius: 1 } : { op, distance: 1 };
    const { topology } = await snapshot([{ op: 'box', size: [10, 8, 4] }, { ...feature, edges: { near: [0, 4, 2] } }]);
    expect(topology.faceOwners!.filter((paths) => paths[0]?.[0] === 1)).toHaveLength(1);
    expect(topology.faceOwners!.filter((paths) => paths[0]?.[0] === 0)).toHaveLength(6);
  });

  it('assigns the inner walls and open rim of a shell to Shell and exterior walls to the stock', async () => {
    const { topology } = await snapshot([{ op: 'box', size: [10, 8, 6] }, { op: 'shell', thickness: 1, open: 'XY', at: 3 }]);
    const faces = topology.faces.map((face, i) => ({ face, owners: topology.faceOwners![i] }));
    const outerWall = faces.find(({ face }) => face.center[0] === -5)!;
    const innerWall = faces.find(({ face }) => face.center[0] === -4)!;
    const rim = faces.find(({ face }) => face.center[2] === 3)!;
    expect(outerWall.owners).toEqual([[0]]);
    expect(innerWall.owners).toEqual([[1]]);
    expect(rim.owners).toEqual([[1]]);
  });

  it('shows the cosmetic thread on its shaft and the bored steps of a counterbore on the hole', async () => {
    const shaft = await snapshot([{ op: 'cylinder', radius: 3, height: 12 }, { op: 'externalThread', thread: 'M6', at: [0, 0, 12], axis: [0, 0, -1], length: 8 }]);
    expect(shaft.topology.faceOwners![shaft.topology.faces.findIndex((face) => face.kind === 'cylinder')]).toEqual([[0], [1]]);
    const stepped = await snapshot([{ op: 'box', size: [20, 20, 12] }, { op: 'hole', diameter: 4, at: [0, 0, 6], depth: 8, profile: { type: 'counterbore', diameter: 7, depth: 2 } }]);
    const surfaces = stepped.topology.faces.filter((_, i) => stepped.topology.faceOwners![i][0][0] === 1);
    expect(surfaces.filter((f) => f.hole).map((f) => f.radius).sort()).toEqual([2, 3.5]);
    expect(surfaces.filter((f) => f.kind === 'plane').map((f) => f.center[2]).sort()).toEqual([-2, 4]);
  });
});
