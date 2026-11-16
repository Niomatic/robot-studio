import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { ModuleLookup, Project } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import { locateKicad } from '../kicad/locator';
import { processFailure, runKicad } from '../kicad/process';
import { fillNativeZones } from '../zones/provider';

/** The circuit-json plotter cannot emit native pours; region boards use KiCad's actual plots. */
export async function nativeRegionGerbers(project: Project, lookup: ModuleLookup, eda: EdaApi, toolsDir?: string) {
  const native = await fillNativeZones(project, lookup, eda, { toolsDir });
  const cli = await locateKicad(toolsDir);
  if (!cli.path || cli.version !== '10.0.8') throw new Error('Zone fabrication requires the pinned KiCad 10.0.8 CLI.');
  const folder = await mkdtemp(join(tmpdir(), 'robot-zone-gerbers-'));
  try {
    await writeFile(join(folder, 'robot.kicad_pcb'), native.boardText);
    const copper = pcbConfiguration(project.pcb).copperLayers.map((layer) => layer === 'top' ? 'F.Cu' : layer === 'bottom' ? 'B.Cu' : `In${layer.slice(5)}.Cu`);
    const invoke = async (args: string[]) => {
      const result = await runKicad(cli.path!, args, { timeoutMs: 120000, cwd: folder });
      if (result.code !== 0 || result.error || result.timedOut || result.cancelled) throw new Error(`Native zone plotting failed: ${processFailure(result)}`);
    };
    await invoke(['pcb', 'export', 'gerbers', '--layers', [...copper, 'F.Mask', 'B.Mask', 'F.Paste', 'B.Paste', 'F.SilkS', 'B.SilkS', 'Edge.Cuts'].join(','), '--no-protel-ext', '--output', folder, join(folder, 'robot.kicad_pcb')]);
    await invoke(['pcb', 'export', 'drill', '--format', 'excellon', '--excellon-units', 'mm', '--excellon-separate-th', '--output', folder, join(folder, 'robot.kicad_pcb')]);
    const names = (await readdir(folder)).filter((name) => /\.(gbr|gbrjob|drl)$/.test(name));
    if (!names.some((name) => /\.gbr$/.test(name)) || !names.some((name) => /\.drl$/.test(name))) throw new Error('Native zone plotting returned no copper or drill files.');
    const files: Record<string, string> = {};
    for (const name of names) {
      if (!/^[A-Za-z0-9_.-]+$/.test(name)) throw new Error('KiCad produced an unsupported output filename.');
      files[name] = await readFile(join(folder, name), 'utf8');
      if (!files[name].length) throw new Error(`Native output ${name} is empty.`);
    }
    return { files, fill: native.fill };
  } finally { await rm(folder, { recursive: true, force: true }); }
}
