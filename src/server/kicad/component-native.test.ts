import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readPinList, type ComponentSpec } from '@core/componentSpec';
import { resolvedFootprint } from '@core/pcbFootprint';
import { Jobs } from '../jobs/Jobs';
import { ProjectStore } from '../store';
import { componentFor, saveComponent } from './components';
import { KicadLibraries } from './KicadLibraries';
import { writeSchematicFiles } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

const SHARE = process.env.ROBOT_STUDIO_KICAD_SHARE ?? 'D:/Robot-Studio/.tools/kicad/share/kicad';
const SOIC = 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm';

it('a component defined from nothing gets KiCad\'s footprint, is placed and changed as one step each, and KiCad reads it with a clean ERC (brief 166, S3e)', async (context) => {
  const cli = await locateKicad();
  if (!existsSync(join(SHARE, 'footprints')) || !cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  process.env.ROBOT_STUDIO_KICAD_SHARE = SHARE;
  const folder = mkdtempSync(join(tmpdir(), 'robot-component-'));
  const store = new ProjectStore(join(folder, 'data'));
  const libraries = new KicadLibraries(new Jobs());
  const run = (command: Parameters<ProjectStore['dispatch']>[0]) => store.dispatch(command, 'test');

  // KiCad's footprints by words, the one with as many pads first.
  const found = await libraries.searchFootprints('SOIC 3.9x4.9', 8);
  expect(found.footprints[0]).toMatch(/^Package_SO:SOIC-8_3\.9x4\.9mm/);
  // A DIP-drawn line driver: 1–4 down the left, 8–5 down the right, as the datasheet draws it.
  const pins = readPinList('1 A1 passive left\n2 A2 passive left\n3 A3 passive left\n4 A4 passive left\n8 B1 passive right\n7 B2 passive right\n6 B3 passive right\n5 B4 passive right');
  const spec: ComponentSpec = { name: 'Line driver', prefix: 'U', category: 'driver', description: 'Four passive lines.', pins, footprint: SOIC };
  const { module, warnings } = await componentFor(spec, undefined, { store, libraries });
  expect(warnings).toEqual([]);
  expect(module.id).toBe('component.line-driver');
  expect(resolvedFootprint(module).pads.map((pad) => pad.pinId).sort()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);

  // Two of it, line for line.
  const u1 = await saveComponent(spec, { place: { boardId: 'PCB1', sheetId: 'SCH1', at: { x: 0, y: 0 } } }, { store, libraries, run });
  const u2 = await saveComponent(spec, { place: { boardId: 'PCB1', sheetId: 'SCH1', at: { x: 1200, y: 0 }, name: 'Second driver' } }, { store, libraries, run });
  expect([u1.id, u2.id]).toEqual(['U1', 'U2']);
  expect(store.project.customModules.filter((def) => def.id === module.id)).toHaveLength(1);
  for (const pin of ['1', '2', '3', '4', '5', '6', '7', '8']) run({ type: 'net.connect', name: `L${pin}`, pins: [{ partId: 'U1', pinId: pin }, { partId: 'U2', pinId: pin }] });

  const generated = await generateSchematic(store.project, store.lookup);
  mkdirSync(join(folder, 'out'));
  const schematic = writeSchematicFiles(join(folder, 'out'), generated);
  const kicad = (args: string[]) => runKicad(cli.path!, args, { timeoutMs: 120_000 });
  const ercResult = await kicad(['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--output', join(folder, 'erc.json'), schematic]);
  const erc = JSON.parse(readFileSync(join(folder, 'erc.json'), 'utf8')) as { sheets: { violations: unknown[] }[] };
  expect(erc.sheets.flatMap((sheet) => sheet.violations)).toEqual([]);
  expect(ercResult.code).toBe(0);
  // KiCad's netlist joins the same pins: each line by the number KiCad gives its pins.
  await kicad(['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', join(folder, 'robot.xml'), schematic]);
  const netlist = readFileSync(join(folder, 'robot.xml'), 'utf8');
  const def = store.lookup(module.id)!, number = (pinId: string) => def.pins!.findIndex((pin) => pin.id === pinId) + 1;
  for (const pin of ['1', '5', '8']) {
    const block = new RegExp(`<net code="\\d+" name="/?L${pin}"[^>]*>([\\s\\S]*?)</net>`).exec(netlist)?.[1] ?? '';
    expect(block).toContain(`<node ref="U1" pin="${number(pin)}"`);
    expect(block).toContain(`<node ref="U2" pin="${number(pin)}"`);
  }

  // Changed: pin 8 gone, its footprint kept — both parts follow, and the line it was on goes, said beforehand.
  const edited = { ...spec, pins: spec.pins.filter((pin) => pin.number !== '8'), footprint: 'keep' };
  const preview = await componentFor(edited, module.id, { store, libraries });
  expect(preview.warnings.join(' ')).toMatch(/Pads? 8 of the footprint has no pin/);
  expect(preview.warnings.join(' ')).toMatch(/Taken off their nets.*U1\.8 \(L8\)/);
  await saveComponent(edited, { moduleId: module.id }, { store, libraries, run });
  expect(store.lookup(module.id)!.pins!.map((pin) => pin.id)).not.toContain('8');
  expect(store.project.nets.some((net) => net.name === 'L8')).toBe(false);
  expect(store.project.nets.filter((net) => /^L\d$/.test(net.name))).toHaveLength(7);
  // A module of the catalogue is not one of the project's own.
  await expect(componentFor(spec, 'connector.header.wr-phd-1x3', { store, libraries })).rejects.toThrow(/not one of this project's own/);
}, 240_000);
