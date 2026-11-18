import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { readKicadNetlist } from '@core/kicadSchematic';
import { parseSx } from '@core/kicadSexpr';
import { makeLookup } from '@core/project';
import { boardSheets } from '@core/schematicSheets';
import { localCompute } from '../compute/ComputeApi';
import { Jobs } from '../jobs/Jobs';
import { KicadLibraries } from './KicadLibraries';
import { readKicadSchematic } from './KicadSchematicImport';
import { writeSchematicFiles } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

/** A net as the pins it joins, written one way whatever their order. */
const joined = (nodes: { ref: string; pin: string }[]) => nodes.map((node) => `${node.ref}.${node.pin}`).sort().join(' ');

it('opens KiCad\'s complex_hierarchy demo as a project, every connection kept — and gives KiCad the same connections back (brief 166, S3d)', async (context) => {
  const cli = await locateKicad();
  const demo = cli.path && resolve(dirname(cli.path), '..', 'share', 'kicad', 'demos', 'complex_hierarchy', 'complex_hierarchy.kicad_pro');
  if (!cli.available || !cli.supported || !demo || !existsSync(demo)) { context.skip(); return; }
  const catalog = new Map(BUILTIN_CATALOG.map((def) => [def.id, def]));
  const library = (id: string) => catalog.get(id);
  const { project, warnings } = await readKicadSchematic(demo, { libraries: new KicadLibraries(new Jobs()), compute: localCompute });
  const lookup = makeLookup(project, library);
  // One sheet file drawn twice: two pages of its own, after the root's.
  expect(boardSheets(project).map((sheet) => sheet.name)).toEqual(['Complex hierarchy: demo', 'ampli_ht_vertical', 'ampli_ht_horizontal']);
  const part = (id: string) => project.parts.find((item) => item.id === id)!;
  expect(part('U201').schematicSheetId).toBe('SCH2');
  expect(part('U301').schematicSheetId).toBe('SCH3');
  // Resistors and capacitors are the studio's own symbols, with their values; the polarised ones too.
  expect(lookup(part('R201').moduleId)!.schematicSymbol).toEqual({ kind: 'resistor', value: '1K' });
  expect(lookup(part('C101').moduleId)!.schematicSymbol?.kind).toBe('capacitor-polarized');
  // A capacitor KiCad turned a quarter lies flat here too.
  expect(part('C201').schematic?.rotation).toBe(90);
  // Pins KiCad flags not connected are flagged here.
  expect(part('U102').schematic?.noConnect).toEqual(expect.arrayContaining(['6', '7']));
  // Footprints from KiCad's own libraries carry their pads; one it cannot draw is said.
  expect(lookup(part('U201').moduleId)!.footprint?.pads).toHaveLength(8);
  expect(warnings.some((warning) => /TO-92_HandSolder/.test(warning))).toBe(true);
  expect(project.parts.every((item) => lookup(item.moduleId)?.pins?.length)).toBe(true);

  // Every net of KiCad's, pin for pin.
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-open-'));
  const run = async (args: string[]) => { const result = await runKicad(cli.path!, args, { timeoutMs: 120_000 }); expect(result.code).toBe(0); };
  await run(['sch', 'export', 'netlist', '--format', 'kicadsexpr', '--output', join(folder, 'theirs.net'), demo.replace(/\.kicad_pro$/, '.kicad_sch')]);
  const theirs = readKicadNetlist(parseSx(readFileSync(join(folder, 'theirs.net'), 'utf8'))).nets.filter((net) => net.nodes.length > 1).map((net) => joined(net.nodes)).sort();
  const ours = project.nets.map((net) => joined(net.nodes.map((node) => ({ ref: node.partId, pin: node.pinId })))).sort();
  expect(ours).toEqual(theirs);
  expect(project.nets.find((net) => net.name === '+12V')!.nodes.map((node) => `${node.partId}.${node.pinId}`)).toEqual(expect.arrayContaining(['U201.8', 'U301.8']));

  // Written back by the studio, KiCad joins the same pins: a box's pins are numbered in their order there, a standard symbol's by id.
  const generated = await generateSchematic(project, lookup);
  mkdirSync(join(folder, 'back'));
  const schematic = writeSchematicFiles(join(folder, 'back'), generated);
  await run(['sch', 'export', 'netlist', '--format', 'kicadsexpr', '--output', join(folder, 'back.net'), schematic]);
  const pinOf = (ref: string, number: string) => { const def = lookup(part(ref).moduleId)!; return def.schematicSymbol ? number : def.pins![Number(number) - 1].id; };
  const back = readKicadNetlist(parseSx(readFileSync(join(folder, 'back.net'), 'utf8'))).nets.filter((net) => net.nodes.length > 1).map((net) => joined(net.nodes.map((node) => ({ ref: node.ref, pin: pinOf(node.ref, node.pin) })))).sort();
  expect(back).toEqual(theirs);
}, 240_000);
