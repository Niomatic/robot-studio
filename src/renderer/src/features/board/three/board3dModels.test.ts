import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { poseMatrix } from '@core/math';
import { padPosition } from '@core/pcb';
import { pcbModelAsset } from '@core/pcbModelAssets';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { boardPoint3d, boardSceneBounds, componentMatrix, projectBoardScene } from './board3d';

function fixture() {
  const project = createProject();
  project.pcb.width = 160; project.pcb.height = 100;
  const def: ModuleDef = { id: 'proof.interface', name: 'Physical carrier interface', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] },
    pins: [{ id: 'GND', name: 'Ground', kind: 'ground' }, { id: 'CABLE', name: 'Module cable', kind: 'passive' }],
    footprint: { width: 62.23, height: 25.4, pads: [
      { number: 'J.1', pinId: 'GND', at: [0, 0], size: [2.4, 1.6], drill: .8, shape: 'oval' },
      { number: 'J.2', pinId: 'GND', at: [3, 0], size: [1.6, 2.2], drill: .9, shape: 'rect' },
    ], holes: [{ id: 'support', at: [8, 5], diameter: 2.5 }], offboardPins: ['CABLE'],
    models: [{ assetId: 'adafruit-815-revc', offset: [-29.21, -6.223, 12], rotation: [0, 0, 0] }],
    provenance: { manufacturer: 'Test only', mpn: 'Not hardware', revision: '1', url: 'https://example.com/interface' } },
  };
  project.parts.push({ id: 'U1', moduleId: def.id, name: 'Physical carrier interface', boardId: 'PCB1', position: [900, 800, 700], rotation: [23, 11, 45] });
  project.pcb.placements.U1 = { x: 80, y: 50, rotation: 37, side: 'bottom' };
  project.nets.push({ id: 'N1', name: 'GND', nodes: [{ partId: 'U1', pinId: 'GND' }] });
  return { project, def };
}

it.each(['top', 'bottom'] as const)('projects %s physical pad aliases, exact pad geometry and footprint mounting bores without extra off-board copper', (side) => {
  const { project, def } = fixture(); project.pcb.placements.U1.side = side;
  const source = structuredClone(project), scene = projectBoardScene(project, () => def, 'PCB1');
  expect(scene.pads.map((pad) => pad.id)).toEqual(['U1.J.1', 'U1.J.2']);
  expect(scene.pads.map((pad) => [pad.pinId, pad.netId, pad.size, pad.drill, pad.shape, pad.rotation])).toEqual([
    ['GND', 'N1', [2.4, 1.6], .8, 'oval', 37], ['GND', 'N1', [1.6, 2.2], .9, 'rect', 37],
  ]);
  for (let i = 0; i < 2; i++) {
    const expected = boardPoint3d(scene.width, scene.height, ...padPosition(project.pcb.placements.U1, def.footprint!.pads![i].at));
    expect(scene.pads[i].x).toBeCloseTo(expected[0]); expect(scene.pads[i].y).toBeCloseTo(expected[1]);
  }
  const expectedHole = boardPoint3d(scene.width, scene.height, ...padPosition(project.pcb.placements.U1, [8, 5]));
  expect(scene.holes.find((hole) => hole.id === 'U1.support')).toEqual({ id: 'U1.support', x: expectedHole[0], y: expectedHole[1], diameter: 2.5, plated: false, cutout: true });
  expect(scene.components[0]).toMatchObject({ kind: 'models', seating: 0, position: [0, 0, side === 'top' ? .8 : -.8] });
  expect(scene.warnings.join(' ')).not.toContain('fallback row');
  expect(project).toEqual(source);
});

it.each(['top', 'bottom'] as const)('places the raw vendor model datum and retained seating gap on the %s outer copper surface', (side) => {
  const { project, def } = fixture(); project.pcb.placements.U1.side = side;
  const scene = projectBoardScene(project, () => def, 'PCB1'), part = scene.components[0], model = part.models[0];
  const frame = componentMatrix(part).multiply(poseMatrix(model.offset, model.rotation));
  const datum = new Vector3(29.21, 6.223, 0).applyMatrix4(frame);
  expect(datum.x).toBeCloseTo(0); expect(datum.y).toBeCloseTo(0); expect(datum.z).toBeCloseTo(side === 'top' ? 12.8 : -12.8);
  const envelope = boardSceneBounds(scene), asset = pcbModelAsset(model.assetId);
  for (const x of [asset.bounds.min[0], asset.bounds.max[0]]) for (const y of [asset.bounds.min[1], asset.bounds.max[1]]) for (const z of [asset.bounds.min[2], asset.bounds.max[2]]) {
    const point = new Vector3(x, y, z).applyMatrix4(frame);
    point.toArray().forEach((value, axis) => { expect(value).toBeGreaterThanOrEqual(envelope.min[axis] - 1e-8); expect(value).toBeLessThanOrEqual(envelope.max[axis] + 1e-8); });
  }
});

it('keeps source-dimensioned accuracy limits visible in the canonical scene warnings', () => {
  const { project, def } = fixture();
  def.footprint!.models = [{ assetId: 'espressif-esp32-devkitc-32ue', offset: [0, 0, 12], rotation: [0, 0, 0] }];
  expect(projectBoardScene(project, () => def, 'PCB1').warnings.join(' ')).toContain('not source-verified');
  def.footprint!.models[0].assetId = 'missing-safe-id';
  const fallback = projectBoardScene(project, () => def, 'PCB1');
  expect(fallback.components[0].kind).toBe('connection');
  expect(fallback.warnings.join(' ')).toContain('unverified fallback');
});
