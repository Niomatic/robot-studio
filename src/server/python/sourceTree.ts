import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { withGenerated } from '@core/codegen';
import type { ModuleLookup, Project } from '@core/types';
import { languageFilePath } from '../language/LanguageWorkspace';

const folderId = (id: string) => `${id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}-${createHash('sha256').update(id).digest('hex').slice(0, 10)}`;

/** A controller's source files as they run: its own, and the files generated from the design (pin map, robot model, motions). */
export function controllerFiles(project: Project, lookup: ModuleLookup, partId: string): { path: string; content: string }[] {
  const part = project.parts.find((p) => p.id === partId);
  const def = part && lookup(part.moduleId);
  if (!part || !def?.programmable) throw new Error(`${partId} is not a programmable controller of this project.`);
  const own = project.firmware.filter((f) => f.partId === partId).map((f) => ({ path: languageFilePath(f.path), content: f.content }));
  return withGenerated(project, lookup, partId, own);
}

/** A file that goes with a controller's code as it is: where it is, and where it goes inside the run folder. */
export interface BesideFile {
  from: string;
  to: string;
}

/** The folder inside a run folder that holds what goes beside the code (the AI models that run on the controller). */
const BESIDE = 'models';

/**
 * Brings the `models` folder of a run folder to what it should hold. A model can be hundreds of megabytes, so a file
 * that is there with the size and time of its source is left; it is copied, never linked — a program that writes
 * into its run folder must not reach the project's own file.
 */
function syncBeside(dir: string, beside: BesideFile[]): void {
  const wanted = new Map(beside.map((f) => [resolve(dir, f.to), f.from]));
  const walk = (folder: string) => {
    if (!existsSync(folder)) return;
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(path);
        if (!readdirSync(path).length) rmSync(path, { recursive: true, force: true });
      } else if (!wanted.has(resolve(path))) rmSync(path, { force: true });
    }
  };
  walk(join(dir, BESIDE));
  for (const [file, from] of wanted) {
    if (relative(join(dir, BESIDE), file).startsWith('..')) throw new Error(`${file} would leave the run folder's ${BESIDE} folder.`);
    const source = statSync(from);
    const there = existsSync(file) ? statSync(file) : null;
    if (there && there.size === source.size && Math.abs(there.mtimeMs - source.mtimeMs) < 2000) continue;
    mkdirSync(dirname(file), { recursive: true });
    copyFileSync(from, file);
    utimesSync(file, source.atime, source.mtime);
  }
}

/**
 * Writes those files into a folder of their own under `root` (emptied first: a file deleted in the
 * project does not linger there) and returns the folder. `beside` are files that go with the code as
 * they are, under models/. Only Robot Studio's own run folder is ever emptied.
 */
export function writeSourceTree(root: string, project: Project, lookup: ModuleLookup, partId: string, beside: BesideFile[] = []): { dir: string; files: string[] } {
  const base = resolve(root);
  const dir = resolve(base, folderId(project.id), folderId(partId));
  if (!dir.startsWith(base + sep)) throw new Error('The run folder would leave Robot Studio\'s data folder.');
  const files = controllerFiles(project, lookup, partId);
  if (existsSync(dir)) for (const entry of readdirSync(dir)) if (entry !== BESIDE) rmSync(join(dir, entry), { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  syncBeside(dir, beside);
  for (const f of files) {
    const file = resolve(dir, f.path);
    if (relative(dir, file).startsWith('..')) throw new Error(`${f.path} would leave the run folder.`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, f.content, 'utf8');
  }
  return { dir, files: [...files.map((f) => f.path), ...beside.map((f) => f.to)] };
}

export const runRoot = (dataDir: string) => join(dataDir, 'run');
