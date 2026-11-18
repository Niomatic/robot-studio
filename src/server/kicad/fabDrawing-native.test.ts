import { existsSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { applyCommand } from '@core/commands';
import { localEda } from '../eda/Eda';
import { loadEda } from '../eda/sidecar';
import { resolvePcbModel } from '../pcbModels';
import { configureNativeBoard } from './board';
import { electricalFixture, fixtureLookup } from './fixture';
import { nativeFootprintBundle, writeFootprintBundle } from './footprintBundle';
import { locateKicad } from './locator';
import { runKicad } from './process';

it('native KiCad reads the fabrication drawing: its dimensions measure the board, and it plots with the outline (brief 159)', async (context) => {
  const cli = await locateKicad();
  const python = cli.path && join(dirname(cli.path), process.platform === 'win32' ? 'python.exe' : 'python3');
  if (!cli.available || !cli.supported || !python || !existsSync(python)) { context.skip(); return; }
  const fixture = electricalFixture(), lookup = fixtureLookup(fixture);
  const project = applyCommand(fixture, { type: 'pcb.drawing.generate' } as never, lookup).project;
  const folder = mkdtempSync(join(tmpdir(), 'robot-fab-drawing-')), board = join(folder, 'robot.kicad_pcb');
  const bundle = await nativeFootprintBundle(await configureNativeBoard(await localEda.kicadPcb(boardCircuit(project, lookup)), project.pcb), project, lookup, resolvePcbModel);
  writeFootprintBundle(folder, bundle.files);
  writeFileSync(board, bundle.text);
  // The board with its dimensions must still be read by the parser our native paths use (kicadts), not only by KiCad.
  expect(((await loadEda()) as unknown as { KicadPcb: { parse(text: string): unknown[] } }).KicadPcb.parse(bundle.text)).toHaveLength(1);
  const script = join(folder, 'dimensions.py');
  writeFileSync(script, 'import pcbnew, sys\nfor item in pcbnew.LoadBoard(sys.argv[1]).GetDrawings():\n    if item.GetClass().startswith("PCB_DIM"): print(item.GetText())\n');
  const read = await runKicad(python, ['-I', script, board], { timeoutMs: 60_000 });
  expect(read.code, read.stderr).toBe(0);
  expect(read.stdout.trim().split(/\r?\n/).sort()).toEqual([`${project.pcb.height} mm`, `${project.pcb.width} mm`].sort());
  const pdf = join(folder, 'drawing.pdf');
  const plot = await runKicad(cli.path!, ['pcb', 'export', 'pdf', '--mode-single', '--black-and-white', '--layers', 'Dwgs.User,Edge.Cuts', '--output', pdf, board], { timeoutMs: 60_000 });
  expect(plot.code, plot.stderr).toBe(0);
  expect(statSync(pdf).size).toBeGreaterThan(1000);
}, 120_000);
