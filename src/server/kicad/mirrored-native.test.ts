import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { applyCommand, type Command } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import { partSymbolLayout } from '@core/schematic';
import type { Project } from '@core/types';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

/** Writes the generated schematic to a folder and runs KiCad's ERC on it: the violations, as "type: description". */
async function erc(cli: string, generated: Awaited<ReturnType<typeof generateSchematic>>): Promise<string[]> {
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-mirrored-'));
  for (const [name, text] of Object.entries({ ...(generated.files ?? { 'robot.kicad_sch': generated.text }), ...generated.libraryFiles })) writeFileSync(join(folder, name), text);
  const root = join(folder, 'robot.kicad_sch');
  const out = join(folder, 'erc.json');
  await runKicad(cli, ['sch', 'erc', '--format', 'json', '--severity-error', '--output', out, root], { timeoutMs: 120_000, cwd: folder });
  const report = JSON.parse(readFileSync(out, 'utf8'));
  return report.sheets.flatMap((sheet: { violations: { type: string; description: string }[] }) => sheet.violations.map((violation) => `${violation.type}: ${violation.description}`));
}

it('native KiCad reads mirrored symbols where the sheet draws them, and a pin flagged not connected as a no-connect', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project: Project = createProject('Mirrored symbols native fixture');
  const catalog = new Map(BUILTIN_CATALOG.map((def) => [def.id, def]));
  const lookup = (id: string) => makeLookup(project, (wanted) => catalog.get(wanted))(id);
  const run = (command: Command) => { const outcome = applyCommand(project, command, lookup); project = outcome.project; return outcome.result; };
  run({ type: 'module.define', module: { id: 'test.box', name: 'Box', category: 'controller', geometry: { primitives: [{ shape: { type: 'box', size: [8, 8, 2] } }] }, pins: [
    ...['A', 'B'].flatMap((name) => [{ id: `L${name}`, name: `L${name}`, kind: 'io', side: 'left' }, { id: `R${name}`, name: `R${name}`, kind: 'io', side: 'right' }]),
    { id: 'VIN', name: 'VIN', kind: 'power_in', side: 'left' }, { id: 'GND', name: 'GND', kind: 'ground', side: 'right' },
  ] } });
  const add = (moduleId: string, x: number, y: number, mirror = false) => {
    const id = String(run({ type: 'part.add', moduleId, boardId: 'PCB1' }).id);
    run({ type: 'part.update', id, patch: { schematic: { x, y, ...(mirror ? { mirror } : {}) } } });
    return id;
  };
  // U2 is mirrored so its right-hand pins face U1; a header is mirrored so its pins face right.
  const left = add('test.box', 100, 100), right = add('test.box', 700, 100, true), header = add('connector.header.wr-phd-1x2', 100, 500, true);
  const pin = (partId: string, pinId: string) => ({ partId, pinId });
  run({ type: 'net.connect', name: 'SIG_A', pins: [pin(left, 'RA'), pin(right, 'RA')] });
  run({ type: 'net.connect', name: 'SIG_B', pins: [pin(left, 'RB'), pin(right, 'RB')] });
  run({ type: 'net.connect', name: 'EXT_A', pins: [pin(header, '1'), pin(left, 'LA')] });
  run({ type: 'net.connect', name: 'EXT_B', pins: [pin(header, '2'), pin(left, 'LB')] });
  for (const id of [left, right]) {
    const layout = partSymbolLayout(project, lookup, project.parts.find((part) => part.id === id)!)!;
    expect(layout.byId.RA.side).toBe(id === right ? 'left' : 'right');
  }

  // Without flags KiCad finds the open supply and ground pins; flagged, it accepts them.
  const open = await erc(cli.path, await generateSchematic(project, lookup));
  expect(open.length, open.join('\n')).toBeGreaterThan(0);
  run({ type: 'schematic.noConnect', pins: [left, right].flatMap((id) => [pin(id, 'VIN'), pin(id, 'GND')]), on: true });
  const generated = await generateSchematic(project, lookup);
  expect(await erc(cli.path, generated)).toEqual([]);

  // The exported symbol of each mirrored part has its pins where the sheet has them.
  const require = createRequire(join(process.cwd(), 'eda/package.json'));
  const { KicadSch } = await import(pathToFileURL(require.resolve('kicadts')).href);
  type ParsedSymbol = { libraryId?: string; libraryName?: string; properties: { key: string; value: string }[]; subSymbols: ParsedSymbol[]; pins: { numberString: string; at: { x: number; y: number } }[] };
  const page = KicadSch.parse(generated.text)[0] as { symbols?: ParsedSymbol[]; libSymbols?: { symbols: ParsedSymbol[] } };
  for (const id of [right, header]) {
    const instance = page.symbols!.find((symbol) => symbol.properties.some((property) => property.key === 'Reference' && property.value === id))!;
    const library = page.libSymbols!.symbols.find((symbol) => symbol.libraryId === instance.libraryId || symbol.libraryName === instance.libraryId)!;
    const native = library.subSymbols.flatMap((symbol) => symbol.pins);
    const part = project.parts.find((item) => item.id === id)!;
    const layout = partSymbolLayout(project, lookup, part)!;
    const def = lookup(part.moduleId)!;
    const number = (pinId: string) => (def.schematicSymbol ? pinId : String(def.pins!.findIndex((item) => item.id === pinId) + 1));
    const [a, b] = id === header ? ['1', '2'] : ['RA', 'LA'];
    const [na, nb] = [native.find((item) => item.numberString === number(a))!, native.find((item) => item.numberString === number(b))!];
    expect(nb.at.x - na.at.x, `${id} X`).toBeCloseTo((layout.byId[b].x - layout.byId[a].x) * 2.54 / 20, 4);
    expect(nb.at.y - na.at.y, `${id} Y`).toBeCloseTo(-(layout.byId[b].y - layout.byId[a].y) * 2.54 / 20, 4);
  }
}, 240_000);
