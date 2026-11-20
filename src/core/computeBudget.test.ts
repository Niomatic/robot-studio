import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { applyCommand } from './commands';
import { normalizeNeed, type ComputeProfile } from './compute';
import { computeBudget, computeIssues } from './computeBudget';
import { runChecks } from './checks';
import { createProject, makeLookup, normalizeModule } from './project';
import type { ModuleLookup, Project } from './types';

/** A made-up computer for the rules alone: the catalogue's own are checked against their data sheets elsewhere. */
const profile: ComputeProfile = {
  kind: 'developer-kit',
  processor: { name: 'Test CPU', cores: 4 },
  memory: { size_GB: 8 },
  accelerator: { name: 'Test GPU', shared: true, performance: [{ value: 40, unit: 'TOPS', basis: 'INT8, sparse' }] },
  power: { min_W: 7, max_W: 25, supply_V: { min: 9, max: 20 } },
  interfaces: [{ kind: 'csi', count: 2, detail: '22-pin CSI' }, { kind: 'can', count: 1 }],
};
const kit = normalizeModule({
  id: 'test.kit', name: 'Test kit', category: 'controller', domain: 'electronic',
  geometry: { primitives: [{ shape: { type: 'box', size: [100, 80, 20] } }] },
  pins: [{ id: 'DC_IN', name: 'DC_IN', kind: 'power_in', vmin: 9, vmax: 20 }, { id: 'GND', name: 'GND', kind: 'ground' }, { id: 'CAN_TX', name: 'CAN_TX', kind: 'output', functions: ['CAN0'] }],
  compute: profile,
}, 'project');
const hat = normalizeModule({
  id: 'test.hat', name: 'Test HAT', category: 'controller', domain: 'electronic',
  geometry: { primitives: [{ shape: { type: 'box', size: [65, 56, 2] } }] },
  ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }],
  compute: { kind: 'accelerator', host: 'Test kit', accelerator: { name: 'NPU', memory_GB: 8, performance: [{ value: 26, unit: 'TOPS' }] }, power: { max_W: 5 } },
}, 'project');
/** One whose supply pin states no range of its own: only its compute profile says what it takes. */
const lowKit = normalizeModule({
  id: 'test.low-kit', name: 'Low kit', category: 'controller', domain: 'electronic',
  geometry: { primitives: [{ shape: { type: 'box', size: [50, 40, 10] } }] },
  pins: [{ id: 'VIN', name: 'VIN', kind: 'power_in' }, { id: 'GND', name: 'GND', kind: 'ground' }],
  compute: { kind: 'board', power: { max_W: 10, supply_V: { min: 5, max: 8 } }, interfaces: [] },
}, 'project');
const def = (id: string) => BUILTIN_CATALOG.find((m) => m.id === id)!;
const camera = def('sensor.camera.rpi-camera-3');

/** A project and a way to change it, as the server does: one command at a time. */
function robot(): { project: Project; run(cmd: Record<string, unknown>): unknown } {
  const state = { project: { ...createProject('Budget'), customModules: [kit, hat, lowKit] } as Project };
  return {
    get project() { return state.project; },
    run(cmd) {
      const out = applyCommand(state.project, cmd as never, lookupOf(state.project));
      state.project = out.project;
      return out.result;
    },
  };
}

const lookupOf = (project: Project): ModuleLookup => makeLookup(project, (id) => BUILTIN_CATALOG.find((m) => m.id === id));
const rules = (project: Project) => computeBudget(project, lookupOf(project)).issues.map((i) => `${i.rule} ${i.severity}`);

describe('the budget of a computer in the robot', () => {
  it('says a computer is not fed yet, and nothing more, while nothing is wired', () => {
    const r = robot();
    r.run({ type: 'part.add', moduleId: 'test.kit' });
    expect(rules(r.project)).toEqual(['compute.power info']);
  });

  it('holds the rail to the voltage it takes — a full battery counts — and says nothing twice', () => {
    const r = robot();
    r.run({ type: 'part.add', moduleId: 'test.kit' });
    r.run({ type: 'part.add', moduleId: 'power.battery.lipo-2s-2200' });
    r.run({ type: 'net.connect', pins: [{ partId: 'U1', pinId: 'DC_IN' }, { partId: 'BT1', pinId: '+' }], name: 'VBAT' });
    // 7.4 V is below what the kit takes: it does not start — an error, where the pin's own check only warns.
    const issues = runChecks(r.project, lookupOf(r.project));
    expect(issues.find((i) => i.code === 'net.undervoltage' && i.parts?.includes('U1'))?.severity).toBe('warning');
    expect(issues.find((i) => i.code === 'compute.supply_range')).toMatchObject({ severity: 'error', parts: ['U1'], message: 'VBAT carries 7.4 V; U1 (Test kit) needs 9–20 V at U1.DC_IN and does not start below it.' });
    r.run({ type: 'net.disconnect', pins: [{ partId: 'U1', pinId: 'DC_IN' }] });
    // A board whose pin states no range: 7.4 V is within 5–8 V, but the pack reaches 8.4 V fully charged.
    r.run({ type: 'part.add', moduleId: 'test.low-kit' });
    r.run({ type: 'net.connect', pins: [{ partId: 'U2', pinId: 'VIN' }, { partId: 'BT1', pinId: '+' }], name: 'VBAT' });
    expect(computeIssues(r.project, lookupOf(r.project)).find((i) => i.code === 'compute.supply_range')).toMatchObject({ severity: 'error', parts: ['U2'], net: 'VBAT', message: expect.stringMatching(/reaches 8\.4 V \(its battery fully charged\); U2 \(Low kit\) takes at most 8 V/) });
    // The pack states its capacity and C rating: 2.2 Ah × 25 C at 7.4 V is plenty. U1, taken off, is fed by nothing: a note.
    expect(computeIssues(r.project, lookupOf(r.project)).filter((i) => i.code === 'compute.power').map((i) => `${i.parts} ${i.severity}`)).toEqual(['U1 info']);
  });

  it('finds a rail whose supply cannot give the peak power, and one that cannot together with its other loads', () => {
    const r = robot();
    r.run({ type: 'part.add', moduleId: 'test.kit' });
    r.run({ type: 'part.add', moduleId: 'power.supply.dc-12v-5a' });
    const id = r.project.parts.find((p) => p.moduleId === 'power.supply.dc-12v-5a')!.id;
    r.run({ type: 'net.connect', pins: [{ partId: 'U1', pinId: 'DC_IN' }, { partId: id, pinId: 'V+' }], name: '+12V' });
    // 12 V × 5 A = 60 W against 25 W: enough.
    expect(rules(r.project)).toEqual([]);
    const budget = computeBudget(r.project, lookupOf(r.project));
    expect(budget.view.computers[0].feeds[0]).toMatchObject({ net: '+12V', volts: 12, available_W: 60, others_W: 0 });
    // Two more kits on the same rail: 75 W from a 60 W supply — each kit alone fits, together they do not.
    r.run({ type: 'part.add', moduleId: 'test.kit' });
    r.run({ type: 'part.add', moduleId: 'test.kit' });
    r.run({ type: 'net.connect', pins: [{ partId: 'U1', pinId: 'DC_IN' }, { partId: 'U2', pinId: 'DC_IN' }, { partId: 'U3', pinId: 'DC_IN' }] });
    expect(rules(r.project)).toEqual(['compute.power warning', 'compute.power warning', 'compute.power warning']);
  });

  it('gives every CSI camera joined to it a port, and says which camera has none', () => {
    const r = robot();
    r.run({ type: 'part.add', moduleId: 'test.kit' });
    for (let i = 0; i < 3; i++) r.run({ type: 'part.add', moduleId: camera.id });
    const cameras = r.project.parts.filter((p) => p.moduleId === camera.id).map((p) => p.id);
    for (const cam of cameras) r.run({ type: 'part.add', moduleId: 'wire.single.28awg', route: [{ partId: cam, at: [0, 0, 0] }, { partId: 'U1', at: [0, 0, 0] }] });
    // A camera only mounted on it is not plugged into it.
    r.run({ type: 'part.add', moduleId: camera.id });
    const mounted = r.project.parts.filter((p) => p.moduleId === camera.id).at(-1)!.id;
    r.project.mates.push({ id: 'MT9', a: { partId: 'U1', portId: 'top' }, b: { partId: mounted, portId: 'back' }, offset: 0, flip: false, angle: 0 } as never);
    expect(computeBudget(r.project, lookupOf(r.project)).view.computers[0].cameras.map((c) => c.partId)).toEqual(cameras);
    const found = computeBudget(r.project, lookupOf(r.project)).issues.find((i) => i.rule === 'compute.csi')!;
    expect(found).toMatchObject({ severity: 'error', parts: ['U1', cameras[2]] });
    expect(found.message).toMatch(/3 CSI cameras are joined to U1 .* 2 camera ports: .* has no port/);
  });

  it('counts an accelerator mated onto it: its figures for a need, its power in the draw', () => {
    const r = robot();
    r.run({ type: 'part.add', moduleId: 'test.kit' });
    r.run({ type: 'part.add', moduleId: 'test.hat' });
    const hatId = r.project.parts.find((p) => p.moduleId === 'test.hat')!.id;
    r.project.mates.push({ id: 'MT1', a: { partId: 'U1', portId: 'top' }, b: { partId: hatId, portId: 'seat' }, offset: 0, flip: false, angle: 0 } as never);
    const need = (raw: Record<string, unknown>) => computeBudget(r.project, lookupOf(r.project), { U1: [normalizeNeed(raw)] }).issues.filter((i) => i.rule === 'compute.need');
    const facts = computeBudget(r.project, lookupOf(r.project)).view.computers[0];
    expect(facts).toMatchObject({ draw_W: 30, memory_GB: 8, accelerator_memory_GB: 8 });
    expect(need({ what: 'Policy', memory_GB: 4, accelerator_memory_GB: 8, performance: { value: 30, unit: 'TOPS', basis: 'INT8 sparse' } })).toEqual([]);
    expect(need({ what: 'Policy', memory_GB: 16 })[0].message).toBe('Policy: needs 16 GB of memory; U1 (Test kit) has 8 GB.');
    // The best figure, not the sum of two accelerators.
    expect(need({ performance: { value: 60, unit: 'TOPS', basis: 'INT8, sparse' } })[0]).toMatchObject({ severity: 'error' });
    // A rate in another unit is not converted: it cannot be compared.
    expect(need({ performance: { value: 1, unit: 'TFLOPS' } })[0]).toMatchObject({ severity: 'info', message: expect.stringMatching(/cannot be compared/) });
    // Cameras and CAN buses stated as needed.
    const more = computeBudget(r.project, lookupOf(r.project), { U1: [normalizeNeed({ what: 'Vision', cameras: 4, can_buses: 2 })] }).issues.map((i) => i.rule);
    expect(more).toEqual(expect.arrayContaining(['compute.csi', 'compute.can']));
  });

  it('runs no budget at all for a robot without a computer', () => {
    const r = robot();
    r.run({ type: 'part.add', moduleId: camera.id });
    expect(computeBudget(r.project, lookupOf(r.project)).view.computers).toEqual([]);
  });
});

describe('a stated need', () => {
  it('is checked as it comes from an agent', () => {
    expect(normalizeNeed({ what: 'Walk', memory_GB: 2, performance: { value: 10, unit: 'TOPS', basis: 'INT8' } })).toEqual({ what: 'Walk', memory_GB: 2, performance: { value: 10, unit: 'TOPS', basis: 'INT8' } });
    expect(() => normalizeNeed({ cameras: 1.5 })).toThrow(/whole number/);
    expect(() => normalizeNeed({ performance: { value: 4 } })).toThrow(/unit/);
  });
});

