import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { applyCommand } from '@core/commands';
import { partSymbolLayout } from '@core/schematic';
import { schematicImageDataUrl } from '@core/schematicAppearanceImage';
import { schematicExportName } from '@core/schematicExport';
import { localEda } from '../eda/Eda';
import { SampleService } from '../samples/SampleService';
import type { SolidService } from '../solids/SolidService';
import { ProjectStore } from '../store';
import { electricalFixture, fixtureLookup, png } from './fixture';
import { KicadService, writeSchematicFiles } from './KicadService';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

it('native KiCad reads H1\'s drawn wires and pictures with the same nets and a clean ERC', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-drawing-'));
  const store = new ProjectStore(join(folder, 'data'));
  await new SampleService(store, null as unknown as SolidService, localEda).open('hexapod', 'test');
  const generated = await generateSchematic(store.project, store.lookup);
  mkdirSync(join(folder, 'out'));
  const schematic = writeSchematicFiles(join(folder, 'out'), generated);
  const page = readFileSync(join(folder, 'out', 'schematic', 'pcb1_sch1.kicad_sch'), 'utf8');
  // The sheet draws IMU_INT and the UART pair with wires on its first page (drawn by hand): wires, and one label each.
  // PI_TO_ESP straight (1 segment), IMU_INT round the left (3), ESP_TO_PI under the Pi (5).
  expect(page.match(/\(wire\b/g)?.length).toBe(9);
  for (const name of ['IMU_INT', 'PI_TO_ESP', 'ESP_TO_PI']) expect(page.match(new RegExp(`\\(global_label "${name}"`, 'g'))).toHaveLength(1);
  // The pictures of the two computers and of the IMU.
  expect(page.match(/\(image\b/g)).toHaveLength(3);

  const run = (args: string[]) => runKicad(cli.path!, args, { timeoutMs: 120_000 });
  expect((await run(['sch', 'erc', '--format', 'json', '--units', 'mm', '--severity-all', '--output', join(folder, 'erc.json'), schematic])).code).toBe(0);
  const erc = JSON.parse(readFileSync(join(folder, 'erc.json'), 'utf8')) as { sheets: { violations: unknown[] }[] };
  expect(erc.sheets.flatMap((sheet) => sheet.violations)).toEqual([]);
  expect((await run(['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', join(folder, 'h1.net'), schematic])).code).toBe(0);
  const xml = readFileSync(join(folder, 'h1.net'), 'utf8');
  for (const net of store.project.nets) {
    const block = new RegExp(`<net\\b[^>]*\\bname="${escape(net.name)}"[^>]*>([\\s\\S]*?)<\\/net>`).exec(xml)?.[1];
    expect(block, `Native net ${net.name} is missing.`).toBeTruthy();
    const actual = [...block!.matchAll(/<node\b[^>]*\bref="([^"]+)"[^>]*\bpin="([^"]+)"/g)].map((match) => `${match[1]}.${match[2]}`).sort();
    const expected = net.nodes.map((node) => {
      const def = store.lookup(store.project.parts.find((part) => part.id === node.partId)!.moduleId)!;
      return `${node.partId}.${def.schematicSymbol ? node.pinId : def.pins!.findIndex((pin) => pin.id === node.pinId) + 1}`;
    }).sort();
    expect(actual, `Native endpoints differ on ${net.name}.`).toEqual(expected);
  }
  // KiCad draws the pictures, and hops where the UART pair crosses (0.61 mm, the project's size 2).
  expect((await run(['sch', 'export', 'svg', '--draw-hop-over', '--output', join(folder, 'svg'), schematic])).code).toBe(0);
  const svg = readFileSync(join(folder, 'svg', readdirSync(join(folder, 'svg')).find((name) => name.includes('Control'))!), 'utf8');
  expect(svg.match(/<image\b/g)).toHaveLength(3);
  expect(svg).toMatch(/A0\.6096 0\.6096/);
}, 300_000);

it('native KiCad sizes a picture that states 72 dpi to fit its band', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project = electricalFixture();
  const part = project.parts[0];
  project = applyCommand(project, { type: 'schematic.appearance.set', target: { kind: 'part', id: part.id }, appearance: { imageDataUrl: schematicImageDataUrl(png(200, 100, 2835)) } }, () => undefined).project;
  const lookup = fixtureLookup(project);
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-picture-'));
  const schematic = writeSchematicFiles(folder, await generateSchematic(project, lookup));
  expect((await runKicad(cli.path, ['sch', 'export', 'svg', '--output', join(folder, 'svg'), schematic], { timeoutMs: 60_000 })).code).toBe(0);
  const svg = readFileSync(join(folder, 'svg', readdirSync(join(folder, 'svg'))[0]), 'utf8');
  const width = Number(/<image\b[^>]*?width="([\d.]+)"/.exec(svg.replace(/\n/g, ' '))?.[1]);
  const band = partSymbolLayout(project, lookup, project.parts[0])!.picture!;
  // A 2 : 1 picture fitted into the band (0.127 mm a sheet unit); at 72 dpi KiCad would draw it 4 × larger.
  expect(width).toBeCloseTo(Math.min((band.x1 - band.x0) * 0.127, 2 * (band.y1 - band.y0) * 0.127), 1);
}, 120_000);

it('native KiCad exports H1 in every format of the Export dialog into a new folder', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-export-'));
  const store = new ProjectStore(join(folder, 'data'));
  await new SampleService(store, null as unknown as SolidService, localEda).open('hexapod', 'test');
  const service = new KicadService(store, localEda, join(folder, 'exports'));
  const destination = join(folder, 'destination with spaces');
  mkdirSync(destination);
  try {
    const started = service.startSchematicExport({ formats: ['kicad', 'pdf', 'svg', 'netlist', 'bom'], folder: destination });
    await vi.waitFor(() => expect(service.job(started.id).status).not.toBe('running'), { timeout: 240_000, interval: 200 });
    const done = service.job(started.id);
    expect(done.status, done.error).toBe('completed');
    const files = (done.result as { files: string[] }).files;
    expect(done.folder).toBe(join(destination, `${schematicExportName(store.project.name)}`));
    for (const file of ['kicad/robot.kicad_sch', 'kicad/pcb1_sch1.kicad_sch', 'hexapod-h1-schematic.pdf', 'hexapod-h1-schematic.net', 'hexapod-h1-schematic-bom.csv']) expect(files).toContain(file);
    expect(files.filter((file) => file.startsWith('svg/') && file.endsWith('.svg'))).toHaveLength(4);
    expect(readFileSync(join(done.folder, 'hexapod-h1-schematic.pdf')).subarray(0, 5).toString()).toBe('%PDF-');
    expect(readFileSync(join(done.folder, 'hexapod-h1-schematic.net'), 'utf8')).toMatch(/\(net\s+\(code/);
    expect(readFileSync(join(done.folder, 'hexapod-h1-schematic-bom.csv'), 'utf8')).toMatch(/U1/);
  } finally { service.close(); }
}, 300_000);
