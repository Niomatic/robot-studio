import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardCircuit, routeRequest } from '@core/boardCircuit';
import { applyCommand, type Command } from '@core/commands';
import { standardPart } from '@core/library/standard';
import { pcbPads, ratsnest } from '@core/pcb';
import { pcbEngineeringReport } from '@core/pcbEngineering';
import { createProject, makeLookup } from '@core/project';
import type { Project } from '@core/types';
import { localEda } from '../eda/Eda';
import { configureNativeBoard, nativeProject } from './board';
import { nativeFootprintBundle, writeFootprintBundle } from './footprintBundle';
import { locateKicad } from './locator';
import { runKicad } from './process';

const id = (family: 'resistor' | 'capacitor', pkg: string, value: number, voltage?: number) => standardPart({ family, package: pkg, value, ...(voltage ? { voltage } : {}) }).id;

/**
 * Standard parts on a board: two 0603 resistors and a radial can on top, wired in a row by top copper,
 * and a tantalum chip alone on the bottom, turned a quarter.
 */
function board(layer: 'top' | 'bottom' = 'top') {
  let project: Project = createProject('Standard parts');
  const run = (cmd: Command) => { const outcome = applyCommand(project, cmd, () => undefined); project = outcome.project; return outcome.result; };
  for (const [moduleId, x, y, rotation, side] of [[id('resistor', '0603', 10e3), 20, 20, 0, 'top'], [id('resistor', '0603', 4700), 30, 20, 0, 'top'], [id('capacitor', 'radial-d5', 47e-6, 25), 50, 20, 0, 'top'], [id('capacitor', 'tant-b', 10e-6, 16), 20, 50, 90, 'bottom']] as const) {
    const part = String(run({ type: 'part.add', moduleId, boardId: 'PCB1' }).id);
    run({ type: 'pcb.place', partId: part, x, y, rotation, side });
  }
  run({ type: 'net.connect', name: 'MID', pins: [{ partId: 'R1', pinId: '2' }, { partId: 'R2', pinId: '1' }] });
  run({ type: 'net.connect', name: 'OUT', pins: [{ partId: 'R2', pinId: '2' }, { partId: 'C1', pinId: '1' }] });
  run({ type: 'pcb.trace.add', net: 'MID', layer, points: [[20.825, 20], [29.175, 20]], width: 0.25 });
  run({ type: 'pcb.trace.add', net: 'OUT', layer: 'top', points: [[30.825, 20], [49, 20]], width: 0.25 });
  return { project, lookup: makeLookup(project, () => undefined) };
}

describe('standard components on a board: surface-mount lands through the PCB pipeline (brief 134)', () => {
  it('puts a land on the side of its part, and joins it only to copper of that side', () => {
    const { project, lookup } = board();
    const pads = pcbPads(project, lookup);
    expect(pads.filter((pad) => pad.partId === 'R1').map((pad) => [pad.key, pad.x, pad.y, pad.size, pad.drill, pad.corner, pad.side])).toEqual([['R1.1', 19.175, 20, [0.8, 0.95], 0, 0.25, 'top'], ['R1.2', 20.825, 20, [0.8, 0.95], 0, 0.25, 'top']]);
    // The tantalum is on the bottom, turned a quarter: its positive land is the one mirrored and turned with it.
    expect(pads.filter((pad) => pad.partId === 'C2').map((pad) => [pad.number, pad.x, pad.y, pad.side, pad.drill])).toEqual([['1', 20, 48.46, 'bottom', 0], ['2', 20, 51.54, 'bottom', 0]]);
    expect(pads.filter((pad) => pad.partId === 'C1').every((pad) => pad.drill === 0.8)).toBe(true);
    expect(ratsnest(project, lookup)).toEqual([]);
    // The same track on the other side of the board passes under the lands without touching them.
    const under = board('bottom');
    expect(ratsnest(under.project, under.lookup).map((line) => [line.net, line.fromPad, line.toPad])).toEqual([['MID', 'R1.2', 'R2.1']]);
  });

  it('asks a router for a land on its side only, and checks no barrel where there is no hole', () => {
    const { project, lookup } = board();
    const job = routeRequest(project, lookup);
    expect(job.parts.find((part) => part.id === 'R1')!.pads.map((pad) => [pad.drill, pad.side])).toEqual([[0, 'top'], [0, 'top']]);
    expect(job.parts.find((part) => part.id === 'C2')!.pads.map((pad) => pad.side)).toEqual(['bottom', 'bottom']);
    // A through-hole pad says nothing new: such a request is what it always was.
    expect(job.parts.find((part) => part.id === 'C1')!.pads.every((pad) => !('side' in pad))).toBe(true);
    const circuit = boardCircuit(project, lookup);
    expect(circuit.filter((element) => element.type === 'pcb_smtpad').map((element) => [element.layer, element.shape, element.width, element.height])).toEqual([
      ['top', 'rect', 0.8, 0.95], ['top', 'rect', 0.8, 0.95], ['top', 'rect', 0.8, 0.95], ['top', 'rect', 0.8, 0.95], ['bottom', 'rect', 2.39, 1.34], ['bottom', 'rect', 2.39, 1.34],
    ]);
    expect(circuit.filter((element) => element.type === 'pcb_plated_hole')).toHaveLength(2);
    const report = pcbEngineeringReport(project, lookup, { temperatureRise: 20, ambient: 40, minCopper: .03, minPlating: .02, widthTolerance: .1, drillTolerance: .05, currents: [], notes: ['Test'], sources: ['https://example.com/test'] });
    expect(report.checks.filter((check) => check.kind === 'pad').map((check) => check.id).sort()).toEqual(['C1.1', 'C1.2']);
  });

  it('passes the local rule check and gives the fabricator paste for the lands', async () => {
    const { project, lookup } = board();
    const circuit = boardCircuit(project, lookup);
    expect(await localEda.check(circuit, { width: project.pcb.width, height: project.pcb.height })).toEqual([]);
    const files = await localEda.gerbers(circuit);
    // Two flashes per 0603 on the top paste layer, the tantalum's two on the bottom one; only the can is drilled.
    expect((files['F_Paste.gbr'].match(/D03\*/g) ?? []).length).toBe(4);
    expect((files['B_Paste.gbr'].match(/D03\*/g) ?? []).length).toBe(2);
    const drill = Object.entries(files).find(([name]) => name.endsWith('.drl'))![1];
    expect((drill.match(/^X-?[\d.]+Y-?[\d.]+$/gm) ?? []).length).toBe(2);
  }, 60_000);

  it('is a board KiCad accepts: lands, rounded corners, silkscreen and the part on the bottom', async (context) => {
    const cli = await locateKicad();
    if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
    const { project, lookup } = board();
    const circuit = boardCircuit(project, lookup), folder = mkdtempSync(join(tmpdir(), 'robot standard parts-'));
    const bundle = await nativeFootprintBundle(await configureNativeBoard(await localEda.kicadPcb(circuit), project.pcb), project, lookup);
    writeFootprintBundle(folder, bundle.files);
    writeFileSync(join(folder, 'robot.kicad_pcb'), bundle.text);
    writeFileSync(join(folder, 'robot.kicad_pro'), await nativeProject(circuit, project.pcb));
    expect(bundle.text).toContain('(pad "1" smd roundrect');
    const flat = bundle.text.replace(/\s+/g, ' ');
    expect(flat).toContain('(layers F.Cu F.Mask F.Paste) (roundrect_rratio 0.25)');
    expect(flat).toContain('(layers B.Cu B.Mask B.Paste)');
    expect(flat).toContain('(attr smd)');
    expect(flat).toContain('(pad "1" thru_hole roundrect (at -1 0 0) (size 1.6 1.6) (drill 0.8) (layers *.Cu *.Mask)');
    expect(Object.keys(bundle.files).filter((name) => name.endsWith('.kicad_mod')).map((name) => name.replace(/_[0-9a-f]{12}\.kicad_mod$/, '').split('/').pop()).sort()).toEqual(['CP_EIA-3528-21_Kemet-B', 'CP_Radial_D5_0mm_P2_00mm', 'R_0603_1608Metric']);
    const drcPath = join(folder, 'drc.json');
    const drc = await runKicad(cli.path, ['pcb', 'drc', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', drcPath, join(folder, 'robot.kicad_pcb')], { timeoutMs: 120_000, cwd: folder });
    const report = JSON.parse(readFileSync(drcPath, 'utf8'));
    expect(report.violations.map((violation: { type: string; description: string }) => `${violation.type}: ${violation.description}`), drc.stdout + drc.stderr).toEqual([]);
    expect(report.unconnected_items).toEqual([]);
  }, 180_000);
});
