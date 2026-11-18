import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { BUILTIN_CATALOG } from '@core/catalog';
import { TEST_POINT_SMD } from '@core/catalog/testPoints';
import { applyCommand } from '@core/commands';
import { libraryModule } from '@core/library';
import { makeLookup } from '@core/project';
import type { Project } from '@core/types';
import { localEda } from '../eda/Eda';
import { resolvePcbModel } from '../pcbModels';
import { configureNativeBoard } from './board';
import { electricalFixture } from './fixture';
import { nativeFootprintBundle, writeFootprintBundle } from './footprintBundle';
import { locateKicad } from './locator';
import { runKicad } from './process';

const catalog = new Map(BUILTIN_CATALOG.map((module) => [module.id, module]));

/** How many pads KiCad flashes on the paste and mask layers of a board. */
async function flashes(cli: string, project: Project, lookup: ReturnType<typeof makeLookup>) {
  const folder = mkdtempSync(join(tmpdir(), 'robot-pad-mask-'));
  const bundle = await nativeFootprintBundle(await configureNativeBoard(await localEda.kicadPcb(boardCircuit(project, lookup)), project.pcb), project, lookup, resolvePcbModel);
  writeFootprintBundle(folder, bundle.files);
  writeFileSync(join(folder, 'robot.kicad_pcb'), bundle.text);
  const result = await runKicad(cli, ['pcb', 'export', 'gerbers', '--layers', 'F.Paste,F.Mask', '--no-protel-ext', '--output', join(folder, 'g'), join(folder, 'robot.kicad_pcb')], { timeoutMs: 60_000 });
  expect(result.code, result.stderr).toBe(0);
  const count = (layer: string) => {
    const file = readdirSync(join(folder, 'g')).find((name) => name.includes(layer.replace('.', '_')))!;
    return (readFileSync(join(folder, 'g', file), 'utf8').match(/D03\*/g) ?? []).length;
  };
  return { text: bundle.text, paste: count('F.Paste'), mask: count('F.Mask') };
}

it('native KiCad takes a pad\'s own mask and paste: a test pad and a pad without paste get no stencil, a covered pad no opening (brief 159)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project = electricalFixture();
  const lookup = makeLookup(project, (id) => catalog.get(id) ?? libraryModule(id));
  const run = (command: unknown) => { project = applyCommand(project, command as never, lookup).project; };
  run({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct' });
  const resistor = project.parts.at(-1)!.id, header = project.parts[0].id;
  run({ type: 'net.connect', net: project.nets[0].id, pins: [{ partId: resistor, pinId: '1' }] });
  run({ type: 'pcb.place', partId: resistor, x: 30, y: 30 });
  run({ type: 'pcb.testpoint.add', net: 'SIGNAL', at: [45, 30] });
  const before = await flashes(cli.path, project, makeLookup(project, (id) => catalog.get(id) ?? libraryModule(id)));
  // The resistor's two lands; the test pad has none, as KiCad's own footprint.
  expect(before.paste).toBe(2);
  run({ type: 'pcb.pad.set', partId: resistor, pads: ['1'], paste: false });
  run({ type: 'pcb.pad.set', partId: resistor, pads: ['2'], mask: .1, paste: -.05 });
  run({ type: 'pcb.pad.set', partId: header, pads: ['1'], mask: false });
  const after = await flashes(cli.path, project, makeLookup(project, (id) => catalog.get(id) ?? libraryModule(id)));
  expect(after.text).toMatch(/\(solder_mask_margin 0\.1\)/);
  expect(after.text).toMatch(/\(solder_paste_margin -0\.05\)/);
  expect(after.paste).toBe(1);
  expect(after.mask).toBe(before.mask - 1);
}, 180_000);
