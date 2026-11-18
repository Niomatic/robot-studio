import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { KicadImportTexts } from '@core/kicadSchematic';
import { boardSheets } from '@core/schematicSheets';
import type { Project } from '@core/types';
import type { ComputeApi } from '../compute/ComputeApi';
import type { Jobs } from '../jobs/Jobs';
import type { ProjectStore } from '../store';
import type { KicadLibraries } from './KicadLibraries';
import { locateKicad } from './locator';
import { processFailure, runKicad } from './process';

/** Whether a path names a KiCad schematic or project, to be opened as a project of this studio (brief 166, S3d). */
export const isKicadPath = (path: string): boolean => /\.kicad_(sch|pro)$/i.test(path);

/** The quoted strings of a token in KiCad's text, unescaped: found without parsing a file of megabytes on the server's thread. */
const quoted = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((match) => match[1].replace(/\\(.)/g, '$1')).filter(Boolean);

/**
 * A KiCad schematic a person brings, read as a project of this studio: KiCad itself works out what is connected (its netlist,
 * hierarchy and power symbols resolved), its sheet files say how each symbol is drawn and where it stands, and each footprint is
 * read from the project's own footprint libraries or KiCad's. The reading and building run in a worker thread (brief 154);
 * nothing of the KiCad project is written to.
 */
export async function readKicadSchematic(path: string, using: { libraries: KicadLibraries; compute: ComputeApi }, options: { toolsDir?: string; signal?: AbortSignal } = {}): Promise<{ project: Project; warnings: string[]; root: string }> {
  const root = path.replace(/\.kicad_pro$/i, '.kicad_sch');
  if (!/\.kicad_sch$/i.test(root)) throw new Error('Open a KiCad schematic (.kicad_sch) or a KiCad project (.kicad_pro).');
  if (!existsSync(root)) throw new Error(root === path ? `${path} was not found.` : `A KiCad project opens by its root schematic, ${basename(root)}, which is not beside it.`);
  if (!(await readFile(root, 'utf8')).slice(0, 400).trimStart().startsWith('(kicad_sch')) throw new Error(`${basename(root)} is not a schematic of KiCad 6 or newer.`);
  const cli = await locateKicad(options.toolsDir, options.signal);
  if (!cli.available || !cli.supported || !cli.path) throw new Error(cli.error ?? 'KiCad 9 or newer reads the schematic, and it was not found on this computer.');
  const folder = await mkdtemp(join(tmpdir(), 'robot-kicad-open-'));
  try {
    const out = join(folder, 'netlist.net');
    const result = await runKicad(cli.path, ['sch', 'export', 'netlist', '--format', 'kicadsexpr', '--output', out, root], { timeoutMs: 120_000, signal: options.signal, cwd: dirname(root) });
    if (result.code !== 0 || result.error || result.timedOut || result.cancelled || !existsSync(out)) throw new Error(`KiCad could not read the schematic: ${processFailure(result)}`);
    const netlist = await readFile(out, 'utf8');
    if (!/\(comp\b/.test(netlist)) throw new Error(`${basename(root)} has no components.`);
    // The hierarchy walked from the root file, each sheet file once however many pages draw it. A sheet's file is written relative to
    // the sheet that draws it (else the project folder); the netlist names it by its path or by its name alone.
    const sheets: KicadImportTexts['sheets'] = [], queue = [root], seen = new Set<string>(), base = dirname(root), warnings: string[] = [];
    while (queue.length) {
      const file = queue.shift()!;
      if (seen.has(file)) continue;
      seen.add(file);
      try {
        const text = await readFile(file, 'utf8');
        sheets.push({ names: [...new Set([relative(base, file).replace(/\\/g, '/'), basename(file)])], text });
        for (const child of quoted(text, /\(property "Sheet ?file" "((?:[^"\\]|\\.)*)"/g)) { const near = resolve(dirname(file), child); queue.push(existsSync(near) ? near : resolve(base, child)); }
      } catch (error) {
        warnings.push(`${relative(base, file)} could not be read (${(error as Error).message}): its parts are placed where there is room.`);
      }
    }
    const footprints: KicadImportTexts['footprints'] = [];
    for (const id of new Set(quoted(netlist, /\(footprint "((?:[^"\\]|\\.)*)"\)/g))) footprints.push([id, await using.libraries.footprint(id, base)]);
    options.signal?.throwIfAborted();
    const read = await using.compute.kicadProject({ name: basename(root, '.kicad_sch'), netlist, sheets, footprints });
    return { project: read.project, warnings: [...warnings, ...read.warnings], root };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** A KiCad schematic opened as a new project of the studio, in its projects folder, the window on its first page (brief 166, S3d). */
export async function openKicadSchematic(path: string, using: { store: ProjectStore; libraries: KicadLibraries; compute: ComputeApi; jobs: Jobs; toolsDir?: string }, origin: string): Promise<Record<string, unknown>> {
  const { store, jobs, toolsDir } = using;
  const read = await jobs.run({ key: 'kicad.open', label: `Opening ${basename(path)} from KiCad`, place: 'schematic' }, (job) => readKicadSchematic(path, using, { toolsDir, signal: job.signal }));
  const file = store.adopt(read.project, origin);
  store.setUi({ workspace: 'schematic', schematicSection: 'boards', boardId: 'PCB1', schematicSheetId: 'SCH1' }, origin);
  const { project } = read;
  return { file, name: project.name, opened: read.root, parts: project.parts.length, nets: project.nets.length, pages: boardSheets(project).map((sheet) => sheet.name), ...(read.warnings.length ? { warnings: read.warnings } : {}) };
}
