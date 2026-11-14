import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { pcbPads } from '@core/pcb';
import { localEda } from '../eda/Eda';
import { configureNativeBoard, nativeProject } from './board';
import { carrierSchematic } from './carrierSchematic';
import { nativeFootprintBundle, writeFootprintBundle } from './footprintBundle';
import { electricalFixture, fixtureLookup } from './fixture';
import { locateKicad } from './locator';
import { runKicad } from './process';
import { generateSchematic } from './schematic';

it('native local libraries preserve arbitrary physical pad IDs, aliases, flipped geometry and carrier pin parity', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const project = electricalFixture(), def = project.customModules[0];
  def.pins!.push({ id: 'CABLE', name: 'Off-board signal', kind: 'passive' });
  def.footprint = { width: 10, height: 14, name: 'FixtureMatingHeader', pads: [
    { number: 'JP3.1', pinId: 'SIG', at: [0, 0], size: [1.7, 1.7], drill: 1, shape: 'circle' },
    { number: 'JP3.2', pinId: 'NC', at: [-2.54, 4], size: [1.7, 1.7], drill: 1, shape: 'rect' },
    { number: 'JP3.3', pinId: 'NC', at: [2.54, 4], size: [2, 1.7], drill: 1, shape: 'oval' },
  ], offboardPins: ['CABLE'], holes: [{ id: 'locator', at: [0, -2.54], diameter: .8 }], provenance: { manufacturer: 'Test fixture', mpn: 'Fixture only', revision: '1', url: 'https://example.com/test-fixture' } };
  project.nets.push({ id: 'CABLE', name: 'EXTERNAL_CABLE', nodes: project.parts.map((part) => ({ partId: part.id, pinId: 'CABLE' })) });
  const right = project.parts[1].id;
  project.pcb.placements[right].side = 'bottom';
  project.pcb.placements[right].rotation = 30;
  project.pcb.holes = [{ id: 'H1', at: [70, 40], diameter: 3.2 }];
  const lookup = fixtureLookup(project), folder = mkdtempSync(join(tmpdir(), 'robot portable footprint with spaces-'));
  const circuit = boardCircuit(project, lookup);
  const bundle = await nativeFootprintBundle(await configureNativeBoard(await localEda.kicadPcb(circuit), project.pcb), project, lookup);
  writeFootprintBundle(folder, bundle.files);
  writeFileSync(join(folder, 'robot.kicad_pcb'), bundle.text);
  writeFileSync(join(folder, 'robot.kicad_pro'), await nativeProject(circuit, project.pcb));
  const carrier = carrierSchematic(project, lookup);
  expect(carrier.project.nets[0].nodes.map((node) => node.pinId)).toEqual(['JP3.1', 'JP3.1']);
  expect(carrier.project.nets.some((net) => net.name === 'EXTERNAL_CABLE')).toBe(false);
  expect((await generateSchematic(project, lookup)).text).toContain('EXTERNAL_CABLE');
  const schematic = await generateSchematic(carrier.project, carrier.lookup, { physicalPinIds: true, markUnused: true, footprintNames: bundle.footprintNames });
  for (const [name, text] of Object.entries({ ...(schematic.files ?? { 'robot.kicad_sch': schematic.text }), ...schematic.libraryFiles })) writeFileSync(join(folder, name), text);
  expect(bundle.text).not.toContain('tscircuit:chip');
  expect(Object.keys(bundle.files).filter((name) => name.endsWith('.kicad_mod'))).toHaveLength(2);
  expect(bundle.text).toContain('(pad "JP3.1" thru_hole circle');
  expect(bundle.text).toContain('(pad "JP3.2" thru_hole rect');
  expect(pcbPads(project, lookup).filter((pad) => pad.pinId === 'NC')).toHaveLength(4);
  const drcPath = join(folder, 'drc.json');
  const drc = await runKicad(cli.path, ['pcb', 'drc', '--schematic-parity', '--format', 'json', '--units', 'mm', '--exit-code-violations', '--output', drcPath, join(folder, 'robot.kicad_pcb')], { timeoutMs: 120_000, cwd: folder });
  const report = JSON.parse(readFileSync(drcPath, 'utf8'));
  expect(report.violations, drc.stdout + drc.stderr).toEqual([]);
  expect(report.unconnected_items).toEqual([]);
  expect(report.schematic_parity).toEqual([]);
  expect(report.ignored_checks.map((check: { key: string }) => check.key)).not.toContain('missing_courtyard');
  expect(drc.code).toBe(0);
  const ercPath = join(folder, 'erc.json');
  const erc = await runKicad(cli.path, ['sch', 'erc', '--format', 'json', '--exit-code-violations', '--output', ercPath, join(folder, 'robot.kicad_sch')], { timeoutMs: 120_000, cwd: folder });
  const ercReport = JSON.parse(readFileSync(ercPath, 'utf8'));
  expect(ercReport.sheets.flatMap((sheet: { violations: unknown[] }) => sheet.violations), erc.stderr).toEqual([]);
  expect(erc.code).toBe(0);
  console.info(`Portable footprint native evidence: ${folder}`);
}, 120_000);
