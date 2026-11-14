import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { localEda } from '../eda/Eda';
import { ProjectStore } from '../store';
import { boardCircuit } from '@core/boardCircuit';
import { KicadService } from './KicadService';
import { electricalFixture, fixtureLookup } from './fixture';
import { locateKicad } from './locator';
import { generateSchematic } from './schematic';
import { runKicad } from './process';

it('native KiCad reads the generated schematic and board and exports their netlist/Gerbers', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-kicad-native with spaces-'));
  const project = electricalFixture();
  const lookup = fixtureLookup(project);
  const schematic = join(folder, 'robot.kicad_sch');
  const board = join(folder, 'robot.kicad_pcb');
  writeFileSync(schematic, (await generateSchematic(project, lookup)).text);
  writeFileSync(board, await localEda.kicadPcb(boardCircuit(project, lookup)));
  const netlist = await runKicad(cli.path, ['sch', 'export', 'netlist', '--format', 'kicadxml', '--output', join(folder, 'robot.net'), schematic], { timeoutMs: 60000 });
  expect(netlist.code, netlist.stderr).toBe(0);
  const xml = readFileSync(join(folder, 'robot.net'), 'utf8');
  const signalNet = /<net\b[^>]*\bname="SIGNAL"[^>]*>([\s\S]*?)<\/net>/.exec(xml)?.[1];
  expect(signalNet, xml).toBeTruthy();
  for (const part of project.parts) expect(signalNet).toMatch(new RegExp(`<node\\b[^>]*\\bref="${part.id}"[^>]*\\bpin="1"`));
  expect(signalNet).not.toMatch(/\bpin="2"/);
  const gerbers = await runKicad(cli.path, ['pcb', 'export', 'gerbers', '--output', join(folder, 'gerbers'), board], { timeoutMs: 60000 });
  expect(gerbers.code, gerbers.stderr).toBe(0);
  const store = new ProjectStore(join(folder, 'studio-data'));
  store.project = project;
  const service = new KicadService(store, localEda, join(folder, 'exports'));
  try {
    const erc = service.startCheck('erc');
    await vi.waitFor(() => expect(service.job(erc.id).status).not.toBe('running'), { timeout: 140000, interval: 100 });
    expect(service.job(erc.id).status, service.job(erc.id).error).toBe('completed');
    const fabrication = service.startFabrication();
    await vi.waitFor(() => expect(service.job(fabrication.id).status).not.toBe('running'), { timeout: 240000, interval: 100 });
    const result = service.job(fabrication.id);
    expect(result.status, result.error).toBe('completed');
    expect(result.result).toMatchObject({ gerbers: expect.any(Array), drills: expect.any(Array), bom: expect.any(String) });
  } finally { service.close(); }
}, 450_000);
