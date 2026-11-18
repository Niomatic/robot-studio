import { expect, it } from 'vitest';
import { boardCircuit } from './boardCircuit';
import { BUILTIN_CATALOG } from './catalog';
import { TEST_POINT_SMD } from './catalog/testPoints';
import { applyCommand } from './commands';
import { libraryModule } from './library';
import { pcbPads } from './pcb';
import { normalizePcbPadOverrides, padOverrideWords, patchPadOverrides } from './pcbPadOverrides';
import { pcbZoneFillSource } from './pcbZones';
import { createProject, makeLookup, normalizeProject } from './project';
import type { Project } from './types';

const catalog = new Map(BUILTIN_CATALOG.map((module) => [module.id, module]));
const RESISTOR = 'std.r.0603.10k.1pct';

function board() {
  let project = createProject('Pads');
  const lookup = makeLookup(project, (id) => catalog.get(id) ?? libraryModule(id));
  const run = (command: unknown) => { project = applyCommand(project, command as never, lookup).project; };
  run({ type: 'part.add', moduleId: RESISTOR });
  run({ type: 'part.add', moduleId: TEST_POINT_SMD });
  const [r, tp] = project.parts;
  run({ type: 'net.connect', name: 'SIG', pins: [{ partId: r.id, pinId: '1' }, { partId: tp.id, pinId: '1' }] });
  run({ type: 'pcb.place', partId: r.id, x: 20, y: 20 });
  run({ type: 'pcb.place', partId: tp.id, x: 30, y: 20 });
  return { project, lookup, r: r.id, tp: tp.id, set: (p: Project, command: Record<string, unknown>) => applyCommand(p, { type: 'pcb.pad.set', ...command } as never, lookup) };
}

it('keeps a pad\'s own mask and paste, checked, and gives a field back to the board with null (brief 159)', () => {
  expect(normalizePcbPadOverrides({ R1: { 1: { mask: .05, paste: false }, 2: {} } })).toEqual({ R1: { 1: { mask: .05, paste: false } } });
  expect(() => normalizePcbPadOverrides({ R1: { 1: { mask: 3 } } })).toThrow(/margin from -0.5 to 1/);
  expect(() => normalizePcbPadOverrides({ R1: { 1: { solder: 1 } } })).toThrow(/unknown setting solder/);
  expect(patchPadOverrides({ R1: { 1: { mask: .1 } } }, 'R1', ['1'], { mask: null })).toBeUndefined();
  expect(padOverrideWords({ mask: false, paste: -.05 })).toBe('covered by mask · paste -0.05 mm');
});

it('sets a land\'s mask and paste in one step, refuses paste where there is none, and leaves the copper\'s fill alone', () => {
  const { project, lookup, r, tp, set } = board();
  const before = pcbZoneFillSource(project, lookup);
  const step = set(project, { partId: r, pads: ['1'], mask: .08, paste: -.04 });
  expect(step.project.pcb.padOverrides).toEqual({ [r]: { 1: { mask: .08, paste: -.04 } } });
  expect(pcbZoneFillSource(step.project, lookup)).toBe(before);
  const pads = pcbPads(step.project, lookup);
  expect(pads.find((pad) => pad.partId === r && pad.number === '1')).toMatchObject({ mask: .08, paste: -.04 });
  expect(pads.find((pad) => pad.partId === tp)?.paste).toBe(false);
  // A test pad's footprint gives no paste: none can be put on it, and the circuit opens no stencil over it.
  expect(() => set(project, { partId: tp, paste: -.02 })).toThrow(/take none/);
  const pastes = (boardCircuit(step.project, lookup) as { type: string }[]).filter((item) => item.type === 'pcb_solder_paste');
  expect(pastes).toHaveLength(2);
  const covered = set(step.project, { partId: r, mask: false, paste: false }).project;
  expect(covered.pcb.padOverrides?.[r]).toEqual({ 1: { mask: false, paste: false }, 2: { mask: false, paste: false } });
  expect((boardCircuit(covered, lookup) as { type: string }[]).filter((item) => item.type === 'pcb_solder_paste')).toHaveLength(0);
  const back = set(covered, { partId: r, mask: null, paste: null }).project;
  expect(back.pcb.padOverrides).toBeUndefined();
  expect(() => set(project, { partId: r, pads: ['9'], mask: 0 })).toThrow(/has no pad 9/);
  expect(() => set(project, { partId: r })).toThrow(/Give mask, paste or both/);
});

it('is saved, and goes with its part', () => {
  const { project, lookup, r, set } = board();
  const p = set(project, { partId: r, mask: .1 }).project;
  expect(normalizeProject(JSON.parse(JSON.stringify(p))).pcb.padOverrides).toEqual(p.pcb.padOverrides);
  expect(applyCommand(p, { type: 'part.remove', ids: [r] } as never, lookup).project.pcb.padOverrides).toBeUndefined();
  const stale = structuredClone(p); stale.parts = stale.parts.filter((part) => part.id !== r);
  expect(normalizeProject(JSON.parse(JSON.stringify(stale))).pcb.padOverrides).toBeUndefined();
});
