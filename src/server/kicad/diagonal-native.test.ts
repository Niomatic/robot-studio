import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { localEda } from '../eda/Eda';
import { SampleService } from '../samples/SampleService';
import type { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { writeSchematicFiles } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

it('native KiCad reads a run drawn with 45° corners as a wire that joins its pins, and the ERC stays clean (brief 166, S3b)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-diagonal-'));
  const store = new ProjectStore(join(folder, 'data'));
  await new SampleService(store, null as unknown as SolidService, localEda).open('hexapod', 'test');
  // H1's ESP_TO_PI runs under the Pi, through four square corners: drawn again with its second corner moved off the first's
  // line and 45° corners, its way down the left now ends in a slant.
  const net = store.project.nets.find((item) => item.name === 'ESP_TO_PI')!;
  const [wire] = store.project.schematicWires![net.id];
  expect(wire.via).toEqual([[440, 280], [440, 640], [860, 640], [860, 300]]);
  store.dispatch({ type: 'schematic.wires.set', net: net.id, wires: [{ ...wire, via: [[440, 280], [480, 640], [860, 640], [860, 300]], diagonal: true }] }, 'ui');
  const generated = await generateSchematic(store.project, store.lookup);
  expect(generated.warnings.some((warning) => warning.startsWith('ESP_TO_PI'))).toBe(false);
  mkdirSync(join(folder, 'out'));
  const schematic = writeSchematicFiles(join(folder, 'out'), generated);
  const page = readFileSync(join(folder, 'out', 'schematic', 'pcb1_sch1.kicad_sch'), 'utf8');
  expect(page.match(/\(global_label "ESP_TO_PI"/g)).toHaveLength(1);
  const ends = [...page.matchAll(/\(wire\s+\(pts\s+\(xy ([-\d.]+) ([-\d.]+)\)\s+\(xy ([-\d.]+) ([-\d.]+)\)/g)];
  expect(ends.some((m) => m[1] !== m[3] && m[2] !== m[4])).toBe(true);
  const result = await runKicad(cli.path, ['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--output', join(folder, 'erc.json'), schematic], { timeoutMs: 120_000 });
  const erc = JSON.parse(readFileSync(join(folder, 'erc.json'), 'utf8')) as { sheets: { violations: { type: string; description: string }[] }[] };
  expect(erc.sheets.flatMap((sheet) => sheet.violations)).toEqual([]);
  expect(result.code).toBe(0);
}, 240_000);
