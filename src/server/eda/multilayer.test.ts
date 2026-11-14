import { describe, expect, it } from 'vitest';
import { boardCircuit, routeRequest } from '@core/boardCircuit';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { ratsnest } from '@core/pcb';
import { configureNativeBoard, nativeProject } from '../kicad/board';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { localEda } from './Eda';
import { locateAutorouter } from './freerouting/locator';

describe('the pinned EDA engines on real multilayer board data', () => {
  for (const copperLayers of [4, 6] as const) it(`runs the installed local autorouter on a ${copperLayers}-layer board with a mounting-hole obstacle`, async (context) => {
    if (!(await locateAutorouter()).available) { context.skip(); return; }
    const p = electricalFixture();
    p.pcb.stackup = { copperLayers, thickness: 1.6 };
    p.pcb.holes = [{ id: 'H1', at: [30, 20], diameter: 3.2 }];
    const lookup = fixtureLookup(p), job = routeRequest(p, lookup);
    const route = await localEda.route(job);
    expect(route.traces.length).toBeGreaterThan(0);
    expect(route.traces.every((trace) => job.layers!.includes(trace.layer))).toBe(true);
    p.pcb.traces = route.traces.map((trace, i) => ({ ...trace, id: `T${i}`, netId: p.nets[0].id }));
    p.pcb.vias = route.vias.map((via, i) => ({ ...via, id: `V${i}`, netId: p.nets[0].id }));
    expect(ratsnest(p, lookup)).toEqual([]);
    expect(await localEda.check(boardCircuit(p, lookup), p.pcb)).toEqual([]);
  }, 120_000);

  for (const copperLayers of [2, 4, 6] as const) it(`preserves ${copperLayers} copper layers, physical stack and NPTH drills`, async () => {
    const p = electricalFixture();
    p.pcb.stackup = { copperLayers, thickness: 1.2, copperThickness: 0.035, solderMaskColor: 'blue' };
    p.pcb.rules = { clearance: 0.3, signalWidth: 0.3, viaDrill: 0.5, viaDiameter: 0.9 };
    p.pcb.holes = [{ id: 'H1', at: [70, 40], diameter: 3.2 }];
    if (copperLayers > 2) p.pcb.traces[0].layer = 'inner1';
    const config = pcbConfiguration(p.pcb), lookup = fixtureLookup(p);
    const circuit = boardCircuit(p, lookup);
    const board = circuit.find((e) => e.type === 'pcb_board')!;
    expect(board).toMatchObject({ num_layers: copperLayers, thickness: 1.2, min_trace_width: 0.3, min_via_hole_diameter: 0.5 });
    expect(routeRequest(p, lookup)).toMatchObject({ layers: config.copperLayers, holes: p.pcb.holes, rules: { clearance: 0.3 } });
    const files = await localEda.gerbers(circuit);
    expect(Object.keys(files).filter((file) => /_Cu\.gbr$/.test(file))).toHaveLength(copperLayers);
    expect(files['drill_npth.drl']).toContain('3.2');
    const text = await configureNativeBoard(await localEda.kicadPcb(circuit), p.pcb);
    expect(text).toContain('(stackup');
    expect(text).toContain('(color "blue")');
    expect(text).toContain('np_thru_hole');
    expect((text.match(/\(type "copper"\)/g) ?? [])).toHaveLength(copperLayers);
    if (copperLayers > 2) expect(text).toMatch(/\(segment[\s\S]*?\(layer "?In1.Cu"?\)/);
    const pro = JSON.parse(await nativeProject(circuit, p.pcb));
    expect(pro.board.design_settings.rules).toMatchObject({ min_clearance: 0.3, min_track_width: 0.3, min_via_diameter: 0.9 });
    expect(pro.net_settings.classes[0]).toMatchObject({ clearance: 0.3, via_diameter: 0.9 });
  }, 30_000);
});
