import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import { ELECTRONICS } from '@core/catalog/electronics';
import { MOTORS } from '@core/catalog/motors';
import { createProject } from '@core/project';
import { symbolLayout } from '@core/schematic';
import type { ModuleDef, PartInstance } from '@core/types';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic, schematicCircuit } from './schematic';

it('native motor circles and battery plates preserve every actual external terminal', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const devices = [...MOTORS, ...ELECTRONICS.filter((def) => def.electricalRole === 'battery')];
  const parts = devices.map((def, index): PartInstance => ({ id: `M${index + 1}`, moduleId: def.id, name: def.name, position: [0, 0, 0], rotation: [0, 0, 0] }));
  const ports = parts.flatMap((part, index) => devices[index].pins!.map((pin) => ({ partId: part.id, pinId: pin.id })));
  const control: ModuleDef = { ...devices[0], id: 'test.external-terminals', category: 'controller', pins: ports.map((_, index) => ({ id: `IO${index}`, name: 'Port', kind: 'io' })) };
  parts.push({ id: 'U1', moduleId: control.id, name: control.name, position: [0, 0, 0], rotation: [0, 0, 0] });
  const defs = [...devices, control];
  const lookup = (id: string) => defs.find((def) => def.id === id);
  const project = { ...createProject('Actual actuator and battery terminals'), parts, nets: ports.map((pin, i) => ({ id: `N${i}`, name: `DEVICE_${i}`, nodes: [pin, { partId: 'U1', pinId: `IO${i}` }] })) };
  const before = JSON.stringify(project);
  expect(schematicCircuit(project, lookup).filter((entry) => entry.type === 'schematic_circle')).toHaveLength(MOTORS.length);
  const generated = await generateSchematic(project, lookup);
  expect(generated.text).toContain('Motor:Motor_DC');
  expect(generated.text).toContain('Device:Battery');
  expect(generated.text.match(/\(circle\s/g)).toHaveLength(MOTORS.length);
  for (const port of ports) expect(Object.values(generated.uuidPins)).toContainEqual(port);
  const require = createRequire(join(process.cwd(), 'eda/package.json'));
  const { KicadSch } = await import(pathToFileURL(require.resolve('kicadts')).href);
  type NativeSymbol = { libraryId: string; at: { x: number; y: number }; properties: { key: string; value: string; at: { x: number; y: number }; effects: { justify?: { horizontal?: string } } }[]; subSymbols: { pins: { numberString: string; at: { x: number; y: number } }[] }[] };
  const parsed = KicadSch.parse(generated.text)[0] as { symbols: NativeSymbol[]; libSymbols: { symbols: NativeSymbol[] } };
  for (const part of parts.slice(0, -1)) {
    const instance = parsed.symbols.find((symbol) => symbol.properties.some((property) => property.key === 'Reference' && property.value === part.id))!;
    const library = parsed.libSymbols.symbols.find((symbol) => symbol.libraryId === instance.libraryId)!;
    const nativePins = library.subSymbols.flatMap((symbol) => symbol.pins);
    const def = lookup(part.moduleId)!, layout = symbolLayout(def), first = layout.pins[0];
    if (layout.device === 'battery') {
      for (const key of ['Reference', 'Value']) {
        const property = instance.properties.find((property) => property.key === key)!;
        expect(property.at.x - instance.at.x, `${part.id} ${key} clears the vertical net labels`).toBeGreaterThan(6);
        expect(property.at.y - instance.at.y).toBeCloseTo(key === 'Reference' ? -1.27 : 1.27, 4);
        expect(property.effects.justify?.horizontal).toBe('left');
      }
    }
    const numberOf = (id: string) => String(def.pins!.findIndex((pin) => pin.id === id) + 1);
    const initial = nativePins.find((pin) => pin.numberString === numberOf(first.pin.id))!;
    for (const pin of layout.pins) {
      const actual = nativePins.find((entry) => entry.numberString === numberOf(pin.pin.id))!;
      expect(actual.at.x - initial.at.x, `${part.id}.${pin.pin.id} X`).toBeCloseTo((pin.x - first.x) * 2.54 / 20, 4);
      expect(actual.at.y - initial.at.y, `${part.id}.${pin.pin.id} Y`).toBeCloseTo(-(pin.y - first.y) * 2.54 / 20, 4);
    }
  }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-devices with spaces-'));
  const schematic = join(folder, 'devices.kicad_sch'), netlist = join(folder, 'devices.net');
  writeFileSync(schematic, generated.text);
  const native = await runKicad(cli.path, ['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', netlist, schematic], { timeoutMs: 60_000 });
  expect(native.code, native.stderr).toBe(0);
  const xml = readFileSync(netlist, 'utf8');
  for (const net of project.nets) {
    const block = new RegExp(`<net\\b[^>]*\\bname="${net.name}"[^>]*>([\\s\\S]*?)<\\/net>`).exec(xml)?.[1];
    expect(block, net.name).toBeTruthy();
    const actual = [...block!.matchAll(/<node\b[^>]*\bref="([^"]+)"[^>]*\bpin="([^"]+)"/g)].map((match) => `${match[1]}.${match[2]}`).sort();
    const expected = net.nodes.map((node) => `${node.partId}.${lookup(parts.find((part) => part.id === node.partId)!.moduleId)!.pins!.findIndex((pin) => pin.id === node.pinId) + 1}`).sort();
    expect(actual, net.name).toEqual(expected);
  }
  expect(JSON.stringify(project)).toBe(before);
}, 120_000);
