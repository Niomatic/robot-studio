import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { emptyBoardLayout } from '@core/boards';
import { padPosition } from '@core/pcb';
import { createProject } from '@core/project';
import { boardPoint3d, componentMatrix, projectBoardScene } from './board3d';

const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);

function fixture() {
  const project = createProject('Two real board views');
  const primary = { id: 'U1', moduleId: 'controller.esp32-devkit-v1', name: 'Primary', boardId: 'PCB1', position: [800, 900, 1000] as [number, number, number], rotation: [23, 44, 91] as [number, number, number] };
  const secondary = { ...structuredClone(primary), id: 'U2', name: 'Secondary', boardId: 'PCB2' };
  project.parts.push(primary, secondary);
  project.pcb.placements.U1 = { x: 30, y: 30, rotation: 0, side: 'top' };
  const extra = emptyBoardLayout(80, 60);
  extra.stackup = { copperLayers: 6, thickness: 2, copperThickness: 0.035 };
  extra.placements.U2 = { x: 40, y: 30, rotation: 90, side: 'bottom' };
  extra.holes = [{ id: 'H1', at: [5, 5], diameter: 3 }];
  extra.traces.push({ id: 'T1', netId: 'N1', layer: 'inner2', width: 0.3, points: [[10, 10], [20, 10]] });
  extra.vias.push({ id: 'V1', netId: 'N1', at: [10, 10], diameter: 0.8, drill: 0.4 });
  project.boards = [{ id: 'PCB1', name: 'Main' }, { id: 'PCB2', name: 'Peripheral', pcb: extra }];
  project.nets.push({ id: 'N1', name: 'LINK', nodes: [{ partId: 'U1', pinId: 'VIN' }, { partId: 'U2', pinId: 'VIN' }] });
  return project;
}

describe('canonical PCB 3D projection', () => {
  it('scopes the requested board exactly once and retains engineering data and assembly poses unchanged', () => {
    const project = fixture(), before = structuredClone(project), scene = projectBoardScene(project, lookup, 'PCB2');
    expect(scene.width).toBe(80); expect(scene.height).toBe(60); expect(scene.thickness).toBe(2);
    expect(scene.components.map((item) => item.id)).toEqual(['U2']);
    expect(scene.components[0].position.slice(0, 2)).toEqual([0, 0]);
    expect(scene.pads.every((pad) => pad.partId === 'U2')).toBe(true);
    expect(scene.traces[0]).toMatchObject({ layer: 'inner2', points: [[-30, 20], [-20, 20]], width: 0.3 });
    expect(scene.holes.find((hole) => hole.id === 'H1')).toMatchObject({ x: -35, y: 25, diameter: 3, plated: false });
    expect(scene.holes.find((hole) => hole.id === 'V1')).toMatchObject({ diameter: 0.4, plated: true });
    expect(project).toEqual(before);
    expect(() => projectBoardScene(project, lookup, 'missing')).toThrow(/does not exist/);
  });

  it.each(['top', 'bottom'] as const)('aligns every %s-side pin with canonical padPosition at arbitrary rotations', (side) => {
    const project = fixture();
    for (const rotation of [0, 37, 90, 180, 270]) {
      const placement = project.pcb.placements.U1 = { x: 43, y: 32, rotation, side };
      const scene = projectBoardScene(project, lookup, 'PCB1'), item = scene.components[0];
      for (const pin of item.def.pins!) {
        const [x, y] = pin.pos!;
        const actual = new Vector3(x, y, 0).applyMatrix4(componentMatrix(item));
        const expected = boardPoint3d(scene.width, scene.height, ...padPosition(placement, pin.pos!));
        expect(actual.x).toBeCloseTo(expected[0], 2); expect(actual.y).toBeCloseTo(expected[1], 2);
      }
      expect(new Vector3(0, 0, 1).transformDirection(componentMatrix(item)).z).toBeCloseTo(side === 'top' ? 1 : -1);
    }
  });

  it.each([2, 4, 6] as const)('maps a %i-layer generic stack to real symmetric copper centres and positive FR4 gaps', (copperLayers) => {
    const project = fixture(); project.pcb.stackup = { copperLayers, thickness: 1.6, copperThickness: 0.035 };
    const scene = projectBoardScene(project, lookup, 'PCB1');
    expect(scene.layers).toHaveLength(copperLayers);
    expect(scene.layers[0].z + scene.copperThickness / 2).toBeCloseTo(0.8);
    expect(scene.layers[copperLayers - 1].z - scene.copperThickness / 2).toBeCloseTo(-0.8);
    expect(scene.dielectric).toHaveLength(copperLayers - 1);
    expect(scene.dielectric.every((gap) => gap.top - gap.bottom >= 0.05)).toBe(true);
    expect(scene.dielectric.reduce((sum, gap) => sum + gap.top - gap.bottom, 0) + copperLayers * scene.copperThickness).toBeCloseTo(1.6);
  });

  it('uses external connection proxies for a servo and battery instead of placing those bodies onto the carrier', () => {
    const project = createProject();
    for (const [index, def] of [lookup('motor.servo.ds3218')!, BUILTIN_CATALOG.find((def) => def.electricalRole === 'battery')!].entries()) {
      const id = `P${index}`;
      project.parts.push({ id, moduleId: def.id, name: def.name, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] });
      project.pcb.placements[id] = { x: 20 + index * 20, y: 20, rotation: 0, side: 'top' };
    }
    const scene = projectBoardScene(project, lookup, 'PCB1');
    expect(scene.components.map((part) => part.kind)).toEqual(['connection', 'connection']);
    expect(scene.warnings.join(' ')).toContain('not mounted device bodies');
  });

  it('keeps invalid overlapping bores out of triangulation and reports them rather than changing the source', () => {
    const project = fixture();
    project.pcb.holes = [{ id: 'BAD', at: padPosition(project.pcb.placements.U1, lookup(project.parts[0].moduleId)!.pins![0].pos!), diameter: 2 }];
    const scene = projectBoardScene(project, lookup, 'PCB1');
    expect(scene.holes.filter((hole) => !hole.cutout).length).toBeGreaterThanOrEqual(2);
    expect(scene.warnings.join(' ')).toContain('not cut in this preview');
    expect(project.pcb.holes[0].diameter).toBe(2);
  });
});
