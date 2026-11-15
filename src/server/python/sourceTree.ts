import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { generatePinMap, pinMapFileName } from '@core/pinmap';
import type { ModuleLookup, Project } from '@core/types';
import { languageFilePath } from '../language/LanguageWorkspace';

const folderId = (id: string) => `${id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}-${createHash('sha256').update(id).digest('hex').slice(0, 10)}`;

/** A controller's source files as they run: its own, and the pin map generated from the wiring. */
export function controllerFiles(project: Project, lookup: ModuleLookup, partId: string): { path: string; content: string }[] {
  const part = project.parts.find((p) => p.id === partId);
  const def = part && lookup(part.moduleId);
  if (!part || !def?.programmable) throw new Error(`${partId} is not a programmable controller of this project.`);
  const own = project.firmware.filter((f) => f.partId === partId).map((f) => ({ path: languageFilePath(f.path), content: f.content }));
  const pins = pinMapFileName(def);
  return own.some((f) => f.path === pins) ? own : [...own, { path: pins, content: generatePinMap(project, lookup, partId) }];
}

/**
 * Writes those files into a folder of their own under `root` (emptied first: a file deleted in the
 * project does not linger there) and returns the folder. Only Robot Studio's own run folder is
 * ever emptied.
 */
export function writeSourceTree(root: string, project: Project, lookup: ModuleLookup, partId: string): { dir: string; files: string[] } {
  const base = resolve(root);
  const dir = resolve(base, folderId(project.id), folderId(partId));
  if (!dir.startsWith(base + sep)) throw new Error('The run folder would leave Robot Studio\'s data folder.');
  const files = controllerFiles(project, lookup, partId);
  rmSync(dir, { recursive: true, force: true });
  for (const f of files) {
    const file = resolve(dir, f.path);
    if (relative(dir, file).startsWith('..')) throw new Error(`${f.path} would leave the run folder.`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, f.content, 'utf8');
  }
  mkdirSync(dir, { recursive: true });
  return { dir, files: files.map((f) => f.path) };
}

export const runRoot = (dataDir: string) => join(dataDir, 'run');
