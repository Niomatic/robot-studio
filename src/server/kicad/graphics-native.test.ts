import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { applyCommand, type Command } from '@core/commands';
import { standardPart } from '@core/library/standard';
import { pcbPads } from '@core/pcb';
import { createProject, makeLookup } from '@core/project';
import type { Project } from '@core/types';
import { localEda } from '../eda/Eda';
import { nativeRegionGerbers } from '../board/nativeRegionOutputs';
import { configureNativeBoard, nativeProject } from './board';
import { graphicUuid, nativeGraphic, withNativeArtwork } from './boardGraphics';
import { nativeFootprintBundle, writeFootprintBundle } from './footprintBundle';
import { locateKicad } from './locator';
import { runKicad } from './process';

/** Two resistors joined on top, a via down to the bottom, and a marking and a mask opening on each side. */
function board(...extra: Parameters<typeof applyCommand>[1][]) {
  let project: Project = createProject('Board graphics');
  const run = (cmd: Command) => { const outcome = applyCommand(project, cmd, () => undefined); project = outcome.project; return outcome.result; };
  const resistor = standardPart({ family: 'resistor', package: '0603', value: 10e3 }).id;
  for (const [x, y, side] of [[20, 20, 'top'], [40, 20, 'top'], [30, 41, 'bottom']] as const) run({ type: 'pcb.place', partId: String(run({ type: 'part.add', moduleId: resistor, boardId: 'PCB1' }).id), x, y, rotation: 0, side });
  run({ type: 'net.connect', name: 'GND', pins: [{ partId: 'R1', pinId: '2' }, { partId: 'R2', pinId: '1' }, { partId: 'R3', pinId: '1' }] });
  run({ type: 'pcb.trace.add', net: 'GND', layer: 'top', points: [[20.825, 20], [39.175, 20]], width: 0.25 });
  const pad = pcbPads(project, makeLookup(project, () => undefined)).find((item) => item.key === 'R3.1')!;
  run({ type: 'pcb.trace.add', net: 'GND', layer: 'bottom', points: [[30, 20], [30, pad.y], [pad.x, pad.y]], width: 0.25 });
  run({ type: 'pcb.via.add', net: 'GND', at: [30, 20] });
  for (const graphic of [
    { id: 'T1', layer: 'top-silk', kind: 'text', at: [30, 10], text: 'H1 "carrier" rev A', height: 1.2 },
    { id: 'T2', layer: 'bottom-silk', kind: 'text', at: [15, 45], text: 'GND', height: 1, rotation: 90 },
    { id: 'L1', layer: 'top-silk', kind: 'line', points: [[10, 30], [25, 30], [25, 35]] },
    { id: 'R1', layer: 'bottom-silk', kind: 'rect', from: [40, 40], to: [50, 45] },
    { id: 'C1', layer: 'top-silk', kind: 'circle', center: [55, 30], radius: 1.5 },
    // Bare copper on the bottom ground track, for a probe's ground clip.
    { id: 'M1', layer: 'bottom-mask', kind: 'rect', from: [28.5, 25], to: [31.5, 31] },
    { id: 'P1', layer: 'top-mask', kind: 'polygon', points: [[60, 50], [66, 50], [63, 55]] },
  ]) run({ type: 'pcb.graphic.set', graphic });
  for (const command of extra) run(command);
  return { project, lookup: makeLookup(project, () => undefined) };
}

describe('silkscreen and mask openings in the native board (brief 155)', () => {
  it('are written in KiCad 10\'s own words, mirrored on the bottom, with stable identities', () => {
    const origin = { x: 100, y: 50 };
    expect(nativeGraphic({ id: 'T2', layer: 'bottom-silk', kind: 'text', at: [15, 45], text: 'say "hi" \\o/', height: 1, rotation: 90, width: .15 }, origin)).toEqual([
      `(gr_text "say \\"hi\\" \\\\o/" (at 115 95 90) (layer "B.SilkS") (uuid "${graphicUuid('T2')}") (effects (font (size 1 1) (thickness 0.15)) (justify mirror)))`,
    ]);
    expect(nativeGraphic({ id: 'L1', layer: 'top-silk', kind: 'line', points: [[0, 0], [1, 0], [1, 1]], width: .15 }, origin)).toHaveLength(2);
    expect(nativeGraphic({ id: 'M1', layer: 'top-mask', kind: 'rect', from: [1, 2], to: [3, 4], filled: true, width: 0 }, origin)[0]).toBe(`(gr_rect (start 101 52) (end 103 54) (stroke (width 0) (type default)) (fill yes) (layer "F.Mask") (uuid "${graphicUuid('M1')}"))`);
    expect(graphicUuid('M1')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const setup = '(kicad_pcb\n\t(setup\n\t\t(pad_to_mask_clearance 0)\n\t\t(tenting front back)\n\t\t(pcbplotparams (mode 1))\n\t)\n)';
    const written = withNativeArtwork(setup, { ...createProject('x').pcb, mask: { expansion: .05, minWeb: .1, tentVias: false } }, origin);
    expect(written.replace(/\s+/g, ' ')).toBe('(kicad_pcb (setup (pad_to_mask_clearance 0.05) (solder_mask_min_width 0.1) (tenting (front no) (back no)) (pcbplotparams (mode 1)) ) )');
    expect(withNativeArtwork(setup, createProject('x').pcb, origin)).toBe(setup);
  });

  it('is a board KiCad loads, keeps item for item, and finds no fault in', async (context) => {
    const cli = await locateKicad();
    if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
    const { project, lookup } = board({ type: 'pcb.mask.set', mask: { expansion: .05, tentVias: false } }, { type: 'pcb.configure', configuration: { stackup: { solderMaskColor: 'white' } } });
    const circuit = boardCircuit(project, lookup), folder = mkdtempSync(join(tmpdir(), 'robot board graphics-'));
    const bundle = await nativeFootprintBundle(await configureNativeBoard(await localEda.kicadPcb(circuit), project.pcb), project, lookup);
    writeFootprintBundle(folder, bundle.files);
    writeFileSync(join(folder, 'robot.kicad_pcb'), bundle.text);
    writeFileSync(join(folder, 'robot.kicad_pro'), await nativeProject(circuit, project.pcb));
    // KiCad reads the board and writes it again in its own form: every graphic and setting is still there.
    const python = join(cli.path, '..', process.platform === 'win32' ? 'python.exe' : 'python3');
    const saved = join(folder, 'saved.kicad_pcb');
    const resave = await runKicad(python, ['-c', `import pcbnew as k; b = k.LoadBoard(r'${join(folder, 'robot.kicad_pcb')}'); k.SaveBoard(r'${saved}', b)`], { timeoutMs: 60_000 });
    expect(resave.code, resave.stderr).toBe(0);
    const native = readFileSync(saved, 'utf8').replace(/\s+/g, ' ');
    expect(native).toContain('(gr_text "H1 \\"carrier\\" rev A"');
    expect(native).toMatch(/\(gr_text "GND" \(at [\d.]+ [\d.]+ 90\) \(layer "B\.SilkS"\).*?\(justify mirror\)/);
    expect((native.match(/\(layer "F\.SilkS"\) \(uuid/g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect(native).toContain(`(uuid "${graphicUuid('M1')}")`);
    expect(native).toMatch(/\(pad_to_mask_clearance 0\.05\)/);
    // KiCad's own colour names, which it matches as written: a white mask, and the black ink printed on it.
    expect(native).toMatch(/\(layer "F\.Mask" \(type "Top Solder Mask"\) \(color "White"\)/);
    expect(native).toMatch(/\(layer "F\.SilkS" \(type "Top Silk Screen"\) \(color "Black"\)/);
    expect(native).toMatch(/\(tenting \(front no\) \(back no\) ?\)/);
    const drcPath = join(folder, 'drc.json');
    const drc = await runKicad(cli.path, ['pcb', 'drc', '--format', 'json', '--units', 'mm', '--severity-all', '--exit-code-violations', '--output', drcPath, join(folder, 'robot.kicad_pcb')], { timeoutMs: 120_000, cwd: folder });
    const report = JSON.parse(readFileSync(drcPath, 'utf8'));
    expect(report.violations.map((violation: { type: string; description: string }) => `${violation.type}: ${violation.description}`), drc.stdout + drc.stderr).toEqual([]);
    expect(readdirSync(folder)).toContain('robot.kicad_pcb');
  }, 180_000);

  it('reaches the Gerbers a board house gets: printed text, the openings, and vias left bare when asked', async (context) => {
    const cli = await locateKicad();
    if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
    const plot = async (...extra: Parameters<typeof applyCommand>[1][]) => { const { project, lookup } = board(...extra); return (await nativeRegionGerbers(project, lookup, localEda)).files; };
    const files = await plot(), layer = (name: string) => Object.entries(files).find(([file]) => file.endsWith(name + '.gbr'))![1];
    // The silkscreen holds the strokes of the text and the drawing; the bottom mask opens the rectangle as a region.
    expect((layer('F_Silkscreen').match(/D01\*/g) ?? []).length).toBeGreaterThan(40);
    expect(layer('B_Silkscreen')).toMatch(/D01\*/);
    expect(layer('B_Mask')).toContain('G36*');
    expect(layer('F_Mask')).toContain('G36*');
    // Vias are covered by default; uncovered, the mask is opened round each of them.
    const viaFlashes = (text: string) => (text.match(/D03\*/g) ?? []).length;
    const tented = viaFlashes(layer('B_Mask')), bare = await plot({ type: 'pcb.mask.set', mask: { tentVias: false } });
    expect(viaFlashes(Object.entries(bare).find(([file]) => file.endsWith('B_Mask.gbr'))![1])).toBe(tented + 1);
  }, 180_000);
});
