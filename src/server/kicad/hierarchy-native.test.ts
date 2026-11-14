import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import { emptyBoardLayout } from '@core/boards';
import { ELECTRONICS } from '@core/catalog/electronics';
import { MOTORS } from '@core/catalog/motors';
import { PASSIVES } from '@core/catalog/passives';
import type { PartInstance } from '@core/types';
import { writeSchematicFiles } from './KicadService';
import { electricalFixture, fixtureLookup } from './fixture';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

function fixture() {
  const project = electricalFixture();
  const pages = [{ id: 'SCH1', name: 'Control' }, { id: 'SCH2', name: 'Power' }];
  project.boards = [{ id: 'PCB1', name: 'Left controller', sheets: pages }, { id: 'PCB2', name: 'Right controller', sheets: structuredClone(pages), pcb: emptyBoardLayout() }];
  project.parts[0].boardId = 'PCB1';
  project.parts[1].boardId = 'PCB1'; project.parts[1].schematicSheetId = 'SCH2';
  project.parts.push({ ...structuredClone(project.parts[0]), id: 'U3', boardId: 'PCB2' }, { ...structuredClone(project.parts[1]), id: 'U4', boardId: 'PCB2' });
  const servo = MOTORS.find((def) => def.pins?.some((pin) => pin.functions?.includes('PWM')))!;
  const battery = ELECTRONICS.find((def) => def.electricalRole === 'battery')!;
  const resistor = PASSIVES.find((def) => def.schematicSymbol?.kind === 'resistor')!;
  const add = (id: string, moduleId: string, extra: Partial<PartInstance> = {}) => project.parts.push({ id, moduleId, name: id, position: [0, 0, 0], rotation: [0, 0, 0], ...extra });
  add('M1', servo.id); add('BT1', battery.id); add('R1', resistor.id, { boardId: 'PCB1', schematicSheetId: 'SCH2' });
  const headers = project.parts.slice(0, 4);
  project.nets = [
    { id: 'N1', name: 'CONTROL', nodes: [...headers.map((part) => ({ partId: part.id, pinId: 'SIG' })), { partId: 'M1', pinId: 'SIG' }, { partId: 'R1', pinId: '1' }] },
    { id: 'N2', name: 'GND', nodes: [...headers.map((part) => ({ partId: part.id, pinId: 'NC' })), { partId: 'M1', pinId: 'GND' }, { partId: 'BT1', pinId: '-' }, { partId: 'R1', pinId: '2' }] },
    { id: 'N3', name: '+6V', nodes: [{ partId: 'M1', pinId: 'V+' }, { partId: 'BT1', pinId: '+' }] },
  ];
  const lookup = (id: string) => [servo, battery, resistor].find((def) => def.id === id) ?? fixtureLookup(project)(id);
  return { project, lookup };
}

it('exports stable board/page children, all root devices and UUID mappings without mutating the document', async () => {
  const { project, lookup } = fixture();
  const before = JSON.stringify(project);
  const generated = await generateSchematic(project, lookup, { rootFilename: 'pcb1_sch1.kicad_sch' });
  expect(Object.keys(generated.files!)).toEqual(['pcb1_sch1.kicad_sch', 'pcb1_sch1_2.kicad_sch', 'pcb1_sch2.kicad_sch', 'pcb2_sch1.kicad_sch', 'pcb2_sch2.kicad_sch']);
  expect(generated.text).toBe(generated.files!['pcb1_sch1.kicad_sch']);
  expect(generated.text).toContain('(sheet');
  expect(generated.text).toContain('(property "Reference" "M1"');
  expect(generated.files!['pcb1_sch2.kicad_sch']).toContain('(property "Reference" "R1"');
  expect(generated.files!['pcb2_sch1.kicad_sch']).toContain('(property "Reference" "U3"');
  const require = createRequire(join(process.cwd(), 'eda/package.json'));
  const { KicadSch } = await import(pathToFileURL(require.resolve('kicadts')).href);
  type RootSymbol = { at: { x: number }; properties: { key: string; value: string; at: { x: number }; effects: { justify?: { horizontal?: string } } }[] };
  const root = KicadSch.parse(generated.text)[0] as { symbols: RootSymbol[]; sheets: { position: { x: number }; size: { width: number } }[]; paper: { size: string } };
  const annotationsRight = Math.max(...root.symbols.flatMap((symbol) => symbol.properties.filter((property) => ['Reference', 'Value'].includes(property.key)).map((property) => property.at.x + property.value.length * 1.27 * (property.effects.justify?.horizontal === 'left' ? 1 : 0.5))));
  expect(Math.min(...root.sheets.map((sheet) => sheet.position.x))).toBeGreaterThan(annotationsRight + 9);
  expect(root.paper.size).toBe('A3');
  for (const part of project.parts) for (const pin of lookup(part.moduleId)!.pins!) expect(Object.values(generated.uuidPins)).toContainEqual({ partId: part.id, pinId: pin.id });
  const repeated = await generateSchematic(project, lookup, { rootFilename: 'pcb1_sch1.kicad_sch' });
  expect(Object.keys(repeated.files!)).toEqual(Object.keys(generated.files!));
  expect(JSON.stringify(project)).toBe(before);
}, 30_000);

it('publishes all pages together and rejects every unsafe filename before writing', () => {
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-atomic-'));
  const text = '(kicad_sch)';
  for (const name of ['../escape.kicad_sch', 'C:\\escape.kicad_sch', 'folder/escape.kicad_sch', 'file:stream.kicad_sch', 'CON.kicad_sch', 'NUL.kicad_sch']) {
    expect(() => writeSchematicFiles(folder, { text, files: { 'robot.kicad_sch': text, [name]: text } })).toThrow(/Unsafe/);
    expect(readdirSync(folder)).toEqual([]);
  }
  expect(() => writeSchematicFiles(folder, { text, files: { 'robot.kicad_sch': text, 'ROBOT.kicad_sch': text } })).toThrow(/duplicate/);
  const path = writeSchematicFiles(folder, { text, files: { 'robot.kicad_sch': text, 'pcb1_sch1.kicad_sch': text } });
  expect(readdirSync(dirname(path)).sort()).toEqual(['pcb1_sch1.kicad_sch', 'robot.kicad_pro', 'robot.kicad_sch']);
  expect(JSON.parse(readFileSync(join(dirname(path), 'robot.kicad_pro'), 'utf8')).erc.erc_exclusions).toEqual([]);
  expect(readFileSync(path, 'utf8')).toBe(text);
  expect(readdirSync(folder)).toEqual(['schematic']);
  expect(existsSync(join(folder, '../escape.kicad_sch'))).toBe(false);
});

it('native KiCad reads the complete hierarchy with exact cross-page/global endpoint sets', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const { project, lookup } = fixture();
  const generated = await generateSchematic(project, lookup);
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-hierarchy with spaces-'));
  const schematic = writeSchematicFiles(folder, generated), netlist = join(folder, 'hierarchy.net');
  const native = await runKicad(cli.path, ['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', netlist, schematic], { timeoutMs: 60_000 });
  expect(native.code, native.stderr).toBe(0);
  const xml = readFileSync(netlist, 'utf8');
  for (const net of project.nets) {
    const name = net.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const block = new RegExp(`<net\\b[^>]*\\bname="${name}"[^>]*>([\\s\\S]*?)<\\/net>`).exec(xml)?.[1];
    expect(block, net.name).toBeTruthy();
    const actual = [...block!.matchAll(/<node\b[^>]*\bref="([^"]+)"[^>]*\bpin="([^"]+)"/g)].map((match) => `${match[1]}.${match[2]}`).sort();
    const expected = net.nodes.map((node) => {
      const def = lookup(project.parts.find((part) => part.id === node.partId)!.moduleId)!;
      return `${node.partId}.${def.schematicSymbol ? node.pinId : def.pins!.findIndex((pin) => pin.id === node.pinId) + 1}`;
    }).sort();
    expect(actual, net.name).toEqual(expected);
  }
  const rendered = await runKicad(cli.path, ['sch', 'export', 'svg', '--output', join(folder, 'svg'), schematic], { timeoutMs: 60_000 });
  expect(rendered.code, rendered.stderr).toBe(0);
  expect(readdirSync(join(folder, 'svg')).filter((name) => name.endsWith('.svg'))).toHaveLength(5);
}, 120_000);
