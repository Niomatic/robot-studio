import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { BUILTIN_CATALOG } from '@core/catalog';
import { PCB_MODULES } from '@core/catalog/pcbModules';
import { TEST_POINTS } from '@core/catalog/testPoints';
import { applyCommand } from '@core/commands';
import { libraryModule } from '@core/library';
import { resolvedFootprint } from '@core/pcbFootprint';
import { makeLookup } from '@core/project';
import type { PcbSide } from '@core/types';
import { localEda } from '../eda/Eda';
import { resolvePcbModel } from '../pcbModels';
import { configureNativeBoard } from './board';
import { electricalFixture } from './fixture';
import { nativeFootprintBundle, writeFootprintBundle } from './footprintBundle';
import { locateKicad } from './locator';
import { runKicad } from './process';

const catalog = new Map(BUILTIN_CATALOG.map((module) => [module.id, module]));
/** What KiCad's DRC says of a silkscreen: on copper, over itself, too near the edge, text too small or too thin. */
const SILK = new Set(['silk_over_copper', 'silk_overlap', 'silk_edge_clearance', 'text_height', 'text_thickness']);

it('every catalogue module\'s silkscreen marking is clean in KiCad\'s DRC at every turn, on the top and on the bottom (brief 168)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project = electricalFixture();
  const lookup = () => makeLookup(project, (id) => catalog.get(id) ?? libraryModule(id));
  const run = (command: unknown) => { project = applyCommand(project, command as never, lookup()).project; };
  const modules = [...PCB_MODULES, ...TEST_POINTS].filter((def) => resolvedFootprint(def).pads.length);
  const turns: [number, PcbSide][] = [0, 90, 180, 270].flatMap((rotation) => (['top', 'bottom'] as const).map((side): [number, PcbSide] => [rotation, side]));
  const steps = modules.map((def) => { const f = resolvedFootprint(def); return Math.max(f.width, f.height) + 10; });
  const width = Math.max(...steps) * turns.length + 20, height = steps.reduce((sum, step) => sum + step, 0) + 50;
  run({ type: 'pcb.board', width, height });
  // Below the fixture's own two headers.
  let y = 40;
  modules.forEach((def, row) => {
    const step = steps[row];
    turns.forEach(([rotation, side], column) => {
      run({ type: 'part.add', moduleId: def.id });
      run({ type: 'pcb.place', partId: project.parts.at(-1)!.id, x: 10 + Math.max(...steps) * (column + .5), y: y + step / 2, rotation, side });
    });
    y += step;
  });
  const folder = mkdtempSync(join(tmpdir(), 'robot-silk-marks-'));
  const bundle = await nativeFootprintBundle(await configureNativeBoard(await localEda.kicadPcb(boardCircuit(project, lookup())), project.pcb), project, lookup(), resolvePcbModel);
  writeFootprintBundle(folder, bundle.files);
  writeFileSync(join(folder, 'robot.kicad_pcb'), bundle.text);
  // The marks reach the board as KiCad's own: footprint text, filled polygons, on both silkscreens, mirrored on the bottom.
  const flat = bundle.text.replace(/\s+/g, ' ').replace(/\s\)/g, ')');
  expect(flat).toMatch(/\(fp_text user "VIN" \(at [-\d.]+ [-\d.]+ [-\d.]+\) \(layer "?F\.SilkS"?\)/);
  expect(flat).toMatch(/\(fp_text user "VIN" \(at [-\d.]+ [-\d.]+ [-\d.]+\) \(layer "?B\.SilkS"?\) \(effects \(font \(size 0\.8 0\.8\) \(thickness 0\.12\)\) \(justify (left|right) mirror\)\)\)/);
  expect(flat).toMatch(/\(fp_poly \(pts [^]*?\) \(layer "?B\.SilkS"?\) \(stroke \(width 0\) \(type solid\)\) \(fill yes\)\)/);
  const drcPath = join(folder, 'drc.json');
  const drc = await runKicad(cli.path, ['pcb', 'drc', '--format', 'json', '--units', 'mm', '--severity-all', '--output', drcPath, join(folder, 'robot.kicad_pcb')], { timeoutMs: 180_000, cwd: folder });
  const report = JSON.parse(readFileSync(drcPath, 'utf8')) as { violations: { type: string; description: string; items: { description: string }[] }[] };
  const silk = report.violations.filter((violation) => SILK.has(violation.type)).map((violation) => `${violation.type}: ${violation.items.map((item) => item.description).join(' / ')}`);
  expect(silk, drc.stdout + drc.stderr).toEqual([]);
}, 300_000);
