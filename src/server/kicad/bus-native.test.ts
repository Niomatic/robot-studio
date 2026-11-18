import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { endOf, sheetSymbols } from '@core/schematicDrawing';
import { projectForSchematicSheet } from '@core/schematicSheets';
import { localEda } from '../eda/Eda';
import { SampleService } from '../samples/SampleService';
import type { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { writeSchematicFiles } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

it('native KiCad reads a bus with its entries and group label, keeps every member one net and finds nothing wrong (brief 166, S3b)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-bus-'));
  const store = new ProjectStore(join(folder, 'data'));
  await new SampleService(store, null as unknown as SolidService, localEda).open('hexapod', 'test');
  // H1's UART between the two computers, gathered on a bus between them: a vertical line half-way from U1's pins to U2's.
  const names = ['ESP_TO_PI', 'PI_TO_ESP'];
  const symbols = sheetSymbols(projectForSchematicSheet(store.project, 'PCB1', 'SCH1'), store.lookup, true, null);
  const pins = store.project.nets.filter((net) => names.includes(net.name)).flatMap((net) => net.nodes.map((node) => endOf(symbols, node)!));
  const x = Math.round((Math.max(...pins.filter((pin) => pin.ref.partId === 'U1').map((pin) => pin.x)) + Math.min(...pins.filter((pin) => pin.ref.partId === 'U2').map((pin) => pin.x))) / 40) * 20;
  const [y0, y1] = [Math.min(...pins.map((pin) => pin.y)) - 60, Math.max(...pins.map((pin) => pin.y)) + 60];
  store.dispatch({ type: 'schematic.bus.set', boardId: 'PCB1', sheetId: 'SCH1', name: 'UART', nets: names, points: [[x, y0], [x, y1]] }, 'ui');
  const generated = await generateSchematic(store.project, store.lookup);
  expect(generated.warnings.filter((warning) => names.some((name) => warning.startsWith(name)))).toEqual([]);
  mkdirSync(join(folder, 'out'));
  const schematic = writeSchematicFiles(join(folder, 'out'), generated);
  const page = readFileSync(join(folder, 'out', 'schematic', 'pcb1_sch1.kicad_sch'), 'utf8');
  expect(page.match(/\(bus\s+\(pts/g)).toHaveLength(1);
  // Four entries: each line leaves one computer and reaches the other, through the bus.
  expect(page.match(/\(bus_entry\b/g)).toHaveLength(4);
  expect(page).toContain('(label "UART{ESP_TO_PI PI_TO_ESP}"');
  const run = (args: string[]) => runKicad(cli.path!, args, { timeoutMs: 120_000 });
  const ercResult = await run(['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--output', join(folder, 'erc.json'), schematic]);
  const erc = JSON.parse(readFileSync(join(folder, 'erc.json'), 'utf8')) as { sheets: { violations: { type: string; description: string }[] }[] };
  expect(erc.sheets.flatMap((sheet) => sheet.violations)).toEqual([]);
  expect(ercResult.code).toBe(0);
  // KiCad's own netlist: each line is still one net joining the same two pins.
  await run(['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', join(folder, 'robot.xml'), schematic]);
  const netlist = readFileSync(join(folder, 'robot.xml'), 'utf8');
  for (const name of names) {
    const net = new RegExp(`<net code="\\d+" name="/?${name}"[^>]*>([\\s\\S]*?)</net>`).exec(netlist)?.[1] ?? '';
    const nodes = [...net.matchAll(/<node ref="([^"]+)" pin="([^"]+)"/g)].map((m) => `${m[1]}.${m[2]}`).sort();
    // KiCad numbers a module's pins in the order the module lists them.
    const number = (partId: string, pinId: string) => store.lookup(store.project.parts.find((part) => part.id === partId)!.moduleId)!.pins!.findIndex((pin) => pin.id === pinId) + 1;
    const expected = store.project.nets.find((item) => item.name === name)!.nodes.map((node) => `${node.partId}.${number(node.partId, node.pinId)}`).sort();
    expect(nodes).toEqual(expected);
  }
}, 240_000);
