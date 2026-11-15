import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import { applyCommand, type Command } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import { partSymbolLayout } from '@core/schematic';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

it('native KiCad reads turned symbols where the sheet draws them: pins, wires and nets (brief 138)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project = createProject('Turned symbols native fixture');
  const lookup = (id: string) => makeLookup(project, () => undefined)(id);
  const run = (command: Command) => { const outcome = applyCommand(project, command, lookup); project = outcome.project; return outcome.result; };
  run({ type: 'module.define', module: { id: 'test.box', name: 'Box', category: 'controller', geometry: { primitives: [{ shape: { type: 'box', size: [8, 8, 2] } }] }, pins: ['A', 'B', 'C'].flatMap((name) => [{ id: `L${name}`, name: `L${name}`, kind: 'io', side: 'left' }, { id: `R${name}`, name: `R${name}`, kind: 'io', side: 'right' }]) } });
  const add = (moduleId: string, x: number, y: number, rotation?: number) => {
    const id = String(run({ type: 'part.add', moduleId, boardId: 'PCB1' }).id);
    run({ type: 'part.update', id, patch: { schematic: { x, y, ...(rotation ? { rotation } : {}) } } });
    return id;
  };
  const left = add('test.box', 100, 100), right = add('test.box', 700, 100);
  const pinY = (id: string, pin: string) => { const part = project.parts.find((item) => item.id === id)!; return part.schematic!.y + partSymbolLayout(project, lookup, part)!.byId[pin].y; };
  // A series resistor laid flat between the boxes, an inductor laid the other way, a tantalum turned over, a capacitor upright.
  const series = add('std.r.0603.10k.1pct', 400, pinY(left, 'RA') - 40, 270);
  const choke = add('std.l.0805.10u', 400, pinY(left, 'RB') + 80, 90);
  const bulk = add('std.c.tant-b.10u.16v', 300, 420, 180);
  const bypass = add('std.c.0603.100n.50v.x7r', 500, 420);
  const pin = (partId: string, pinId: string) => ({ partId, pinId });
  run({ type: 'net.connect', name: 'IN', pins: [pin(left, 'RA'), pin(series, '1')] });
  run({ type: 'net.connect', name: 'OUT', pins: [pin(series, '2'), pin(right, 'LA'), pin(bypass, '1')] });
  run({ type: 'net.connect', name: 'FILTERED', pins: [pin(left, 'RB'), pin(choke, '2'), pin(bulk, '1')] });
  run({ type: 'net.connect', name: 'RETURN', pins: [pin(choke, '1'), pin(right, 'LB'), pin(bulk, '2'), pin(bypass, '2')] });

  const generated = await generateSchematic(project, lookup);
  // The exported symbol of each part has its pins where the sheet has them, turned.
  const require = createRequire(join(process.cwd(), 'eda/package.json'));
  const { KicadSch } = await import(pathToFileURL(require.resolve('kicadts')).href);
  type ParsedSymbol = { libraryId?: string; libraryName?: string; properties: { key: string; value: string }[]; subSymbols: ParsedSymbol[]; pins: { numberString: string; at: { x: number; y: number } }[] };
  const pages = Object.values(generated.files ?? { 'robot.kicad_sch': generated.text }).map((text) => KicadSch.parse(text)[0] as { symbols?: ParsedSymbol[]; libSymbols?: { symbols: ParsedSymbol[] } });
  for (const id of [series, choke, bulk]) {
    const page = pages.find((item) => item.symbols?.some((symbol) => symbol.properties.some((property) => property.key === 'Reference' && property.value === id)))!;
    expect(page, `${id} is on no exported page`).toBeTruthy();
    const instance = page.symbols!.find((symbol) => symbol.properties.some((property) => property.key === 'Reference' && property.value === id))!;
    const library = page.libSymbols!.symbols.find((symbol) => symbol.libraryId === instance.libraryId || symbol.libraryName === instance.libraryId)!;
    const native = library.subSymbols.flatMap((symbol) => symbol.pins);
    const layout = partSymbolLayout(project, lookup, project.parts.find((part) => part.id === id)!)!;
    const [one, two] = ['1', '2'].map((number) => native.find((item) => item.numberString === number)!);
    expect(two.at.x - one.at.x, `${id} X`).toBeCloseTo((layout.byId['2'].x - layout.byId['1'].x) * 2.54 / 20, 4);
    expect(two.at.y - one.at.y, `${id} Y`).toBeCloseTo(-(layout.byId['2'].y - layout.byId['1'].y) * 2.54 / 20, 4);
  }

  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-turned with spaces-'));
  for (const [name, text] of Object.entries({ ...(generated.files ?? { 'robot.kicad_sch': generated.text }), ...generated.libraryFiles })) writeFileSync(join(folder, name), text);
  const root = join(folder, Object.keys(generated.files ?? { 'robot.kicad_sch': '' }).find((name) => name === 'robot.kicad_sch') ?? Object.keys(generated.files!)[0]);
  const netlist = join(folder, 'turned.net');
  const exported = await runKicad(cli.path, ['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', netlist, root], { timeoutMs: 60000, cwd: folder });
  expect(exported.code, exported.stderr).toBe(0);
  const xml = readFileSync(netlist, 'utf8');
  for (const net of project.nets) {
    const block = new RegExp(`<net\\b[^>]*\\bname="/?${net.name}"[^>]*>([\\s\\S]*?)<\\/net>`).exec(xml)?.[1];
    expect(block, `Missing ${net.name}`).toBeTruthy();
    const actual = [...block!.matchAll(/<node\b[^>]*\bref="([^"]+)"[^>]*\bpin="([^"]+)"/g)].map((match) => match[1]).sort();
    expect(actual, net.name).toEqual(net.nodes.map((node) => node.partId).sort());
  }
  const ercPath = join(folder, 'erc.json');
  const erc = await runKicad(cli.path, ['sch', 'erc', '--format', 'json', '--severity-error', '--exit-code-violations', '--output', ercPath, root], { timeoutMs: 120_000, cwd: folder });
  const report = JSON.parse(readFileSync(ercPath, 'utf8'));
  expect(report.sheets.flatMap((sheet: { violations: { type: string; description: string }[] }) => sheet.violations.map((violation) => `${violation.type}: ${violation.description}`)), erc.stderr).toEqual([]);
}, 180_000);
