import { describe, expect, it } from 'vitest';
import { boardCircuit, routeRequest } from '@core/boardCircuit';
import { applyCommand, type Command } from '@core/commands';
import { PCB_RULES, ratsnest } from '@core/pcb';
import { createProject } from '@core/project';
import type { ModuleLookup, Project } from '@core/types';
import { localEda } from './Eda';
import { locateAutorouter } from './freerouting/locator';

/**
 * The EDA core (tscircuit) on a small board made through ordinary commands: a row of
 * six pins on each side, turned and mirrored, with a supply, a ground and three signals
 * that have to cross.
 */

const header = (id: string) => ({
  id,
  name: id,
  category: 'controller',
  geometry: { primitives: [{ shape: { type: 'box', size: [16, 3, 2] }, position: [0, 0, 1] }] },
  pins: ['VCC', 'GND', 'A', 'B', 'C', 'NC'].map((name, i) => ({ id: name, name, kind: name === 'VCC' ? 'power_in' : name === 'GND' ? 'ground' : 'io', pos: [(i - 2.5) * 2.54, 0] })),
});

function board(): { project: Project; lookup: ModuleLookup; run: (cmd: Command) => Record<string, unknown> } {
  const state = { project: createProject('board') };
  const none: ModuleLookup = () => undefined;
  const run = (cmd: Command) => {
    const out = applyCommand(state.project, cmd, none);
    state.project = out.project;
    return out.result;
  };
  run({ type: 'module.define', module: header('test.left') });
  run({ type: 'module.define', module: header('test.right') });
  const a = run({ type: 'part.add', moduleId: 'test.left' }).id as string;
  const b = run({ type: 'part.add', moduleId: 'test.right' }).id as string;
  run({ type: 'pcb.board', width: 60, height: 40 });
  run({ type: 'pcb.place', partId: a, x: 12, y: 20, rotation: 90 });
  run({ type: 'pcb.place', partId: b, x: 48, y: 20, rotation: 90, side: 'bottom' });
  const wire = (name: string, from: string, to: string) => run({ type: 'net.connect', name, pins: [{ partId: a, pinId: from }, { partId: b, pinId: to }] });
  wire('+5V', 'VCC', 'VCC');
  wire('GND', 'GND', 'GND');
  // crossed on purpose: the signals cannot all stay on one layer
  wire('SIG_A', 'A', 'C');
  wire('SIG_B', 'B', 'B');
  wire('SIG_C', 'C', 'A');
  return {
    get project() {
      return state.project;
    },
    lookup: (id) => state.project.customModules.find((m) => m.id === id),
    run,
  };
}

describe('EDA core', () => {
  it('describes the board as a routing job in our own coordinates', () => {
    const t = board();
    const job = routeRequest(t.project, t.lookup);
    expect(job).toMatchObject({ width: 60, height: 40, rules: PCB_RULES });
    expect(job.parts.map((p) => p.pads.length)).toEqual([6, 6]);
    expect(job.nets.map((n) => [n.name, n.width])).toEqual([['+5V', 0.6], ['GND', 0.6], ['SIG_A', 0.25], ['SIG_B', 0.25], ['SIG_C', 0.25]]);
  });

  it('routes every connection, passes the design rules, and writes fabrication files', async (context) => {
    if (!(await locateAutorouter()).available) { context.skip(); return; }
    const t = board();
    const routed = await localEda.route(routeRequest(t.project, t.lookup));
    expect(routed.traces.length).toBeGreaterThanOrEqual(5);
    expect(new Set(routed.traces.map((x) => x.net))).toEqual(new Set(['+5V', 'GND', 'SIG_A', 'SIG_B', 'SIG_C']));
    // supply nets are routed wider than signals
    expect(Math.max(...routed.traces.filter((x) => x.net === 'GND').map((x) => x.width))).toBeCloseTo(0.6, 2);
    for (const via of routed.vias) expect([via.drill, via.diameter]).toEqual([PCB_RULES.viaDrill, PCB_RULES.viaDiameter]);

    t.run({ type: 'pcb.route.set', traces: routed.traces, vias: routed.vias });
    expect(ratsnest(t.project, t.lookup)).toEqual([]); // by our own reckoning nothing is left open

    const circuit = boardCircuit(t.project, t.lookup);
    expect(await localEda.check(circuit, t.project.pcb)).toEqual([]);

    const files = await localEda.gerbers(circuit);
    expect(Object.keys(files).sort()).toEqual(['B_Cu.gbr', 'B_Mask.gbr', 'B_Paste.gbr', 'B_SilkScreen.gbr', 'Edge_Cuts.gbr', 'F_Cu.gbr', 'F_Mask.gbr', 'F_Paste.gbr', 'F_SilkScreen.gbr', 'drill-L1-L2.drl']);
    // every pad and every via is drilled, at its own size
    const drill = Object.entries(files).find(([name]) => name.endsWith('.drl'))![1];
    expect((drill.match(/^X-?[\d.]+Y-?[\d.]+$/gm) ?? []).length).toBe(12 + routed.vias.length);

    const kicad = await localEda.kicadPcb(circuit);
    expect(kicad.startsWith('(kicad_pcb')).toBe(true);
    expect((kicad.match(/\(pad /g) ?? []).length).toBe(12);
    expect((kicad.match(/\(segment/g) ?? []).length).toBeGreaterThan(4);
  }, 180_000);

  it('finds copper drawn too close to another net', async () => {
    const t = board();
    const pad = (ref: string) => {
      const job = routeRequest(t.project, t.lookup);
      const [part, pin] = ref.split('.');
      const at = job.parts.find((p) => p.id === part)!.pads.find((p) => p.pin === pin)!;
      return [at.x, at.y] as [number, number];
    };
    const [a, b] = t.project.parts.map((p) => p.id);
    // A straight track from A's pin to B's, drawn by hand straight through the pads of the other nets' row.
    t.run({ type: 'pcb.trace.add', net: 'SIG_A', points: [pad(`${a}.A`), pad(`${a}.B`), pad(`${b}.C`)], width: 0.25 });
    const found = await localEda.check(boardCircuit(t.project, t.lookup), t.project.pcb);
    expect(found.length).toBeGreaterThan(0);
    expect(found[0].message).toBeTruthy();
  }, 120_000);
});
