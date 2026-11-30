import { expect, it } from 'vitest';
import { applyCommand, type Command } from '../commands';
import { portWorld } from '../mate';
import { createProject } from '../project';
import type { ModuleLookup, Project } from '../types';
import { BUILTIN_CATALOG as CATALOG } from '.';

const lookup: ModuleLookup = (id) => CATALOG.find((m) => m.id === id);

it('slides an MGN12H on its rail by their travel axes, its seals clear of the rail profile', () => {
  expect([100, 150, 200, 300, 400, 500].every((L) => lookup(`linear.rail.mgn12-${L}`)?.specs.length_mm === L)).toBe(true);
  expect(lookup('transmission.leadscrew.t8x8-150')?.specs.lead_mm).toBe(8);

  let project: Project = createProject('Rail');
  const run = (cmd: Command) => {
    const out = applyCommand(project, cmd, lookup);
    project = out.project;
    return out.result as { id: string };
  };
  const rail = run({ type: 'part.add', moduleId: 'linear.rail.mgn12-200', position: [0, 0, 0] }).id;
  const block = run({ type: 'part.add', moduleId: 'linear.carriage.mgn12h', position: [0, 50, 0] }).id;
  const mate = run({ type: 'mate.create', a: { partId: rail, portId: 'travel' }, b: { partId: block, portId: 'travel' }, offset: 40 }).id;
  run({ type: 'joint.define', mateId: mate, joint: { type: 'prismatic', min: -50, max: 50 } });
  const at = () => {
    const part = project.parts.find((p) => p.id === block)!;
    return portWorld(part, lookup('linear.carriage.mgn12h')!.ports!.find((p) => p.id === 'rail')!).position;
  };
  expect(at()).toEqual([40, 0, 8]);
  run({ type: 'joint.move', values: { [mate]: 30 } });
  expect(at()).toEqual([70, 0, 8]);

  // Nothing of the rail stands above its top, where the carriage runs.
  for (const p of lookup('linear.rail.mgn12-200')!.geometry.primitives) {
    const h = p.shape.type === 'box' ? p.shape.size[2] : p.shape.type === 'cylinder' ? p.shape.height : 0;
    expect((p.position?.[2] ?? 0) + h / 2).toBeLessThanOrEqual(8 + 1e-9);
  }
  // Nothing of the carriage reaches into the rail's 12 × 8 section below its top (carriage z = 3 rests on it).
  for (const p of lookup('linear.carriage.mgn12h')!.geometry.primitives) {
    if (p.shape.type !== 'box') continue;
    const [, sy, sz] = p.shape.size;
    const [, y, z] = p.position ?? [0, 0, 0];
    const below = z - sz / 2 < 3;
    expect(!below || Math.abs(y) - sy / 2 >= 6).toBe(true);
  }
});
