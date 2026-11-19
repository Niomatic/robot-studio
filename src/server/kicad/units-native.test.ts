import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { componentModule, readPinList } from '@core/componentSpec';
import { partSymbolLayout } from '@core/schematic';
import { suggestedUnits } from '@core/schematicUnits';
import { Jobs } from '../jobs/Jobs';
import { ProjectStore } from '../store';
import { KicadLibraries } from './KicadLibraries';
import { writeSchematicFiles } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

const SHARE = process.env.ROBOT_STUDIO_KICAD_SHARE ?? 'D:/Robot-Studio/.tools/kicad/share/kicad';

it('native KiCad reads parts drawn as sub-components — KiCad\'s own LM358 in its units, a microcontroller split by its ports — with a clean ERC and the same nets (brief 166, S3g)', async (context) => {
  const cli = await locateKicad();
  if (!existsSync(join(SHARE, 'symbols')) || !cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  process.env.ROBOT_STUDIO_KICAD_SHARE = SHARE;
  const folder = mkdtempSync(join(tmpdir(), 'robot-units-'));
  const store = new ProjectStore(join(folder, 'data'));
  const run = (command: Parameters<ProjectStore['dispatch']>[0]) => store.dispatch(command, 'test');
  const { module: opamp } = await new KicadLibraries(new Jobs()).module('Amplifier_Operational', 'LM358', 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm');
  expect(opamp.units).toEqual(['A', 'B', 'C']);
  const amp = String(run({ type: 'part.addModule', module: opamp, boardId: 'PCB1', schematic: { x: 100, y: 100 } }).id);
  const mcu = componentModule({ name: 'Port MCU', prefix: 'U', category: 'controller', description: '', footprint: null, pins: readPinList([...Array.from({ length: 6 }, (_, i) => `${i + 1} PA${i} passive`), ...Array.from({ length: 6 }, (_, i) => `${i + 7} PB${i} passive`)].join('\n')) }, 'component.port-mcu');
  const chip = String(run({ type: 'component.define', module: mcu, place: { boardId: 'PCB1', schematic: { x: 100, y: 900 } } }).id);
  run({ type: 'schematic.symbol.units', moduleId: mcu.id, units: suggestedUnits(mcu, 'prefix') });
  // The PB box moved below its PA box; the op-amp's power unit apart from its two amplifiers.
  run({ type: 'schematic.unit.move', id: chip, unit: 2, x: 100, y: 1500 });
  const layout = partSymbolLayout(store.project, store.lookup, store.project.parts.find((part) => part.id === amp)!)!;
  expect(layout.units!.map((unit) => unit.name)).toEqual(['A', 'B', 'C']);
  // Wired across sub-components and between the parts: A's output to PA0, B's output to PB0, the ports to each other.
  // KiCad's LM358: pins 1–3 are amplifier A (1 its output), 5–7 amplifier B (7 its output), 4 and 8 the supplies in unit C.
  expect(layout.units!.map((unit) => unit.layout.pins.map((pin) => pin.pin.id).sort())).toEqual([['1', '2', '3'], ['5', '6', '7'], ['4', '8']]);
  const pinOf = (unit: number, id: string) => layout.units![unit].layout.byId[id].pin.id;
  run({ type: 'net.connect', name: 'AMP_A', pins: [{ partId: amp, pinId: pinOf(0, '1') }, { partId: chip, pinId: '1' }] });
  run({ type: 'net.connect', name: 'AMP_B', pins: [{ partId: amp, pinId: pinOf(1, '7') }, { partId: chip, pinId: '7' }] });
  run({ type: 'net.connect', name: 'PORTS', pins: [{ partId: chip, pinId: '2' }, { partId: chip, pinId: '8' }] });

  const generated = await generateSchematic(store.project, store.lookup, { markUnused: true });
  mkdirSync(join(folder, 'out'));
  const schematic = writeSchematicFiles(join(folder, 'out'), generated);
  const kicad = (args: string[]) => runKicad(cli.path!, args, { timeoutMs: 120_000 });
  await kicad(['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--output', join(folder, 'erc.json'), schematic]);
  const erc = JSON.parse(readFileSync(join(folder, 'erc.json'), 'utf8')) as { sheets: { violations: { type: string; description: string }[] }[] };
  expect(erc.sheets.flatMap((sheet) => sheet.violations).filter((violation) => !/not connected|unconnected/i.test(violation.description))).toEqual([]);
  // Each part is one component in KiCad's netlist, with one footprint; its pins joined as the sheet joins them.
  await kicad(['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', join(folder, 'robot.xml'), schematic]);
  const netlist = readFileSync(join(folder, 'robot.xml'), 'utf8');
  expect([...netlist.matchAll(/<comp ref="([^"]+)"/g)].map((match) => match[1]).sort()).toEqual([amp, chip].sort());
  for (const net of store.project.nets) {
    const block = new RegExp(`<net code="\\d+" name="/?${net.name}"[^>]*>([\\s\\S]*?)</net>`).exec(netlist)?.[1] ?? '';
    for (const node of net.nodes) {
      const def = store.lookup(store.project.parts.find((part) => part.id === node.partId)!.moduleId)!;
      expect(block).toContain(`<node ref="${node.partId}" pin="${def.pins!.findIndex((pin) => pin.id === node.pinId) + 1}"`);
    }
  }
}, 240_000);
