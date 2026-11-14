import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import { applyCommand, type Command } from '@core/commands';
import { PASSIVES } from '@core/catalog/passives';
import { createProject, makeLookup } from '@core/project';
import { symbolLayout } from '@core/schematic';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic, schematicCircuit } from './schematic';

it('native KiCad keeps resistor, capacitor polarity, connector and generic-module endpoints exact', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project = createProject('Standard symbols native fixture');
  const lookup = (id: string) => makeLookup(project, () => undefined)(id);
  const run = (command: Command) => { project = applyCommand(project, command, lookup).project; };
  // Repeated printed pin names remain separate terminals, as with RaspberryPi's 5V/GND headers.
  run({ type: 'module.define', module: { id: 'test.generic', name: 'Generic module', category: 'controller', geometry: { primitives: [{ shape: { type: 'box', size: [8, 8, 2] } }] }, pins: [{ id: 'GPIO', name: 'Signal', kind: 'io' }, { id: 'RETURN', name: 'Return', kind: 'passive' }, { id: 'AUX', name: 'Signal', kind: 'passive' }] } });
  run({ type: 'part.add', moduleId: 'test.generic' });
  for (const def of PASSIVES.filter((def) => def.schematicSymbol?.kind !== 'resistor' || def.specs.resistance_ohm === 10000)) {
    // Reversed array order must never reverse real polarized pin numbers.
    run({ type: 'module.define', module: { ...def, id: `test.${def.id}`, pins: def.specs.capacitor_type === 'tantalum' ? [...def.pins!].reverse() : def.pins } });
    run({ type: 'part.add', moduleId: `test.${def.id}` });
  }
  const generic = project.parts[0];
  const standard = project.parts.slice(1);
  run({ type: 'net.connect', name: 'SIGNAL_ONE', pins: [{ partId: generic.id, pinId: 'GPIO' }, ...standard.map((part) => ({ partId: part.id, pinId: '1' }))] });
  run({ type: 'net.connect', name: 'RETURN_TWO', pins: [{ partId: generic.id, pinId: 'RETURN' }, ...standard.map((part) => ({ partId: part.id, pinId: '2' }))] });
  run({ type: 'net.connect', name: 'AUX_THREE', pins: [{ partId: generic.id, pinId: 'AUX' }, { partId: standard.at(-1)!.id, pinId: '3' }] });
  const before = JSON.stringify(project);
  const circuit = schematicCircuit(project, lookup);
  expect(circuit.filter((entry) => entry.type === 'schematic_component' && entry.is_box_with_pins === true)).toHaveLength(0);
  expect(circuit.filter((entry) => entry.type === 'schematic_component' && entry.is_box_with_pins === false)).toHaveLength(project.parts.length);
  const expectedPrimitives = project.parts.reduce((count, part) => count + symbolLayout(lookup(part.moduleId)!).primitives.length, 0);
  expect(circuit.filter((entry) => entry.type === 'schematic_line' || entry.type === 'schematic_rect')).toHaveLength(expectedPrimitives);
  const generated = await generateSchematic(project, lookup);
  expect(generated.text).toContain('Symbol provenance');
  expect(generated.text).toContain('CC-BY-SA-4.0 WITH KiCad-libraries-exception');
  expect(generated.text).toContain('Device:C_Polarized');
  for (const part of standard) expect(generated.text).toContain(`(property "Value" "${lookup(part.moduleId)!.schematicSymbol!.value}"`);
  for (const part of project.parts) {
    for (const pin of lookup(part.moduleId)!.pins!) expect(Object.values(generated.uuidPins)).toContainEqual({ partId: part.id, pinId: pin.id });
  }
  // Parse with the writer's maintained KiCad library; verify exported relative geometry, not just connectivity.
  const require = createRequire(join(process.cwd(), 'eda/package.json'));
  const { KicadSch } = await import(pathToFileURL(require.resolve('kicadts')).href);
  type ParsedSymbol = { libraryId?: string; libraryName?: string; properties: { key: string; value: string }[]; subSymbols: ParsedSymbol[]; pins: { numberString: string; at: { x: number; y: number } }[] };
  const parsed = KicadSch.parse(generated.text)[0] as { symbols: ParsedSymbol[]; libSymbols: { symbols: ParsedSymbol[] } };
  for (const part of project.parts) {
    const instance = parsed.symbols.find((symbol) => symbol.properties.some((property) => property.key === 'Reference' && property.value === part.id))!;
    const library = parsed.libSymbols.symbols.find((symbol) => symbol.libraryId === instance.libraryId || symbol.libraryName === instance.libraryId)!;
    const nativePins = library.subSymbols.flatMap((symbol) => symbol.pins);
    const def = lookup(part.moduleId)!;
    const layout = symbolLayout(def);
    const numberOf = (id: string) => def.schematicSymbol ? id : String(def.pins!.findIndex((pin) => pin.id === id) + 1);
    const first = layout.pins[0];
    const nativeFirst = nativePins.find((pin) => pin.numberString === numberOf(first.pin.id))!;
    for (const pin of layout.pins) {
      const actual = nativePins.find((native) => native.numberString === numberOf(pin.pin.id))!;
      expect(actual.at.x - nativeFirst.at.x, `${part.id}.${pin.pin.id} X`).toBeCloseTo((pin.x - first.x) * 2.54 / 20, 4);
      expect(actual.at.y - nativeFirst.at.y, `${part.id}.${pin.pin.id} Y`).toBeCloseTo(-(pin.y - first.y) * 2.54 / 20, 4);
    }
  }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-symbols with spaces-'));
  const schematic = join(folder, 'symbols.kicad_sch');
  const netlist = join(folder, 'symbols.net');
  writeFileSync(schematic, generated.text);
  const native = await runKicad(cli.path, ['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', netlist, schematic], { timeoutMs: 60000 });
  expect(native.code, native.stderr).toBe(0);
  const xml = readFileSync(netlist, 'utf8');
  for (const net of project.nets) {
    const block = new RegExp(`<net\\b[^>]*\\bname="${net.name}"[^>]*>([\\s\\S]*?)<\\/net>`).exec(xml)?.[1];
    expect(block, `Missing ${net.name}`).toBeTruthy();
    const actual = [...block!.matchAll(/<node\b[^>]*\bref="([^"]+)"[^>]*\bpin="([^"]+)"/g)].map((match) => `${match[1]}.${match[2]}`).sort();
    const expected = net.nodes.map((node) => {
      const part = project.parts.find((part) => part.id === node.partId)!;
      const def = lookup(part.moduleId)!;
      return `${part.id}.${def.schematicSymbol ? node.pinId : def.pins!.findIndex((pin) => pin.id === node.pinId) + 1}`;
    }).sort();
    expect(actual, net.name).toEqual(expected);
  }
  const rendered = await runKicad(cli.path, ['sch', 'export', 'svg', '--output', join(folder, 'svg'), schematic], { timeoutMs: 60000 });
  expect(rendered.code, rendered.stderr).toBe(0);
  const svg = readdirSync(join(folder, 'svg')).find((file) => file.endsWith('.svg'));
  expect(svg).toBeTruthy();
  expect(readFileSync(join(folder, 'svg', svg!), 'utf8')).toContain('<svg');
  expect(JSON.stringify(project)).toBe(before);
}, 120_000);
