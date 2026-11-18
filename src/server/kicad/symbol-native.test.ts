import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { symbolLayout } from '@core/schematic';
import { localEda } from '../eda/Eda';
import { SampleService } from '../samples/SampleService';
import type { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { writeSchematicFiles } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

it('native KiCad reads a box with pins on its top and bottom and a turned connector, the ERC clean and the same nets (brief 166, S3c)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-symbol-'));
  const store = new ProjectStore(join(folder, 'data'));
  await new SampleService(store, null as unknown as SolidService, localEda).open('hexapod', 'test');
  // H1's vision computer drawn as a datasheet draws it: its supplies on top, its grounds at the bottom.
  const moduleId = store.project.parts.find((part) => part.id === 'U2')!.moduleId;
  const def = store.lookup(moduleId)!;
  const layout = symbolLayout(def);
  const ordered = (['left', 'right'] as const).flatMap((side) => layout.pins.filter((pin) => pin.side === side).sort((a, b) => a.y - b.y));
  const side = (name: string) => /^(3V3|5V)$/.test(name) ? 'top' as const : /^GND/.test(name) ? 'bottom' as const : undefined;
  const pins = ordered.map((pin) => ({ id: pin.pin.id, side: side(pin.pin.name) ?? pin.side as 'left' | 'right' }));
  expect(pins.filter((pin) => pin.side === 'top').length).toBeGreaterThan(0);
  expect(pins.filter((pin) => pin.side === 'bottom').length).toBeGreaterThan(0);
  store.dispatch({ type: 'schematic.symbol.set', moduleId, pins }, 'ui');
  // And a pin header on the page, a connector, turned a quarter: its column of pins lies as a row.
  const header = String(store.dispatch({ type: 'part.add', moduleId: 'connector.header.wr-phd-1x3', boardId: 'PCB1', schematicSheetId: 'SCH1', schematic: { x: -400, y: 900 } }, 'ui').id);
  const ground = store.project.nets.find((net) => net.name === 'GND')!;
  store.dispatch({ type: 'net.connect', name: 'HEADER_IO', pins: [{ partId: header, pinId: '1' }, { partId: 'U1', pinId: 'D4' }] }, 'ui');
  store.dispatch({ type: 'net.connect', pins: [{ partId: header, pinId: '2' }], net: ground.id }, 'ui');
  store.dispatch({ type: 'schematic.noConnect', pins: [{ partId: header, pinId: '3' }], on: true }, 'ui');
  const placed = store.project.parts.find((part) => part.id === header)!;
  store.dispatch({ type: 'part.update', id: header, patch: { schematic: { ...placed.schematic!, rotation: 90 } } }, 'ui');
  const generated = await generateSchematic(store.project, store.lookup);
  mkdirSync(join(folder, 'out'));
  const schematic = writeSchematicFiles(join(folder, 'out'), generated);
  const run = (args: string[]) => runKicad(cli.path!, args, { timeoutMs: 120_000 });
  const ercResult = await run(['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--output', join(folder, 'erc.json'), schematic]);
  const erc = JSON.parse(readFileSync(join(folder, 'erc.json'), 'utf8')) as { sheets: { violations: unknown[] }[] };
  expect(erc.sheets.flatMap((sheet) => sheet.violations)).toEqual([]);
  expect(ercResult.code).toBe(0);
  // KiCad's netlist joins the same pins: every net of U2 holds its pin, by the number KiCad gives it.
  await run(['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', join(folder, 'robot.xml'), schematic]);
  const netlist = readFileSync(join(folder, 'robot.xml'), 'utf8');
  const number = (pinId: string) => def.pins!.findIndex((pin) => pin.id === pinId) + 1;
  for (const net of store.project.nets.filter((item) => item.nodes.some((node) => node.partId === 'U2' || node.partId === header))) {
    const block = new RegExp(`<net code="\\d+" name="/?${net.name.replace(/[+]/g, '\\+')}"[^>]*>([\\s\\S]*?)</net>`).exec(netlist)?.[1] ?? '';
    for (const node of net.nodes.filter((item) => item.partId === 'U2')) expect(block).toContain(`<node ref="U2" pin="${number(node.pinId)}"`);
    // A connector's pins are numbered by their own ids.
    for (const node of net.nodes.filter((item) => item.partId === header)) expect(block).toContain(`<node ref="${header}" pin="${node.pinId}"`);
  }
}, 240_000);
