import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep, win32 } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildSketch } from '@core/sketch';
import type { ModuleLookup, Project } from '@core/types';
import { CompilationDatabase } from './CompilationDatabase';

export interface LanguageFile {
  path: string;
  file: string;
  uri: string;
  text: string;
}

export interface PreparedWorkspace {
  root: string;
  partId: string;
  fqbn: string;
  files: LanguageFile[];
  /** Compiler arguments and working directories; source body edits do not change it. */
  contextIdentity: string;
  mode: 'board' | 'generic';
  warning?: string;
}

const folderId = (id: string) => `${id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}-${createHash('sha256').update(id).digest('hex').slice(0, 16)}`;
const manifest = '.robot-studio-files.json';

function canonicalDirectory(path: string): string {
  const absolute = resolve(path);
  let parent = absolute;
  while (!existsSync(parent)) {
    if (dirname(parent) === parent) throw new Error('The language data directory has no existing filesystem root.');
    parent = dirname(parent);
  }
  // clangd expands Windows 8.3 aliases, so return the same file identity from the start.
  return resolve(realpathSync.native(parent), relative(parent, absolute));
}

/** Reject Windows aliases and reserved runtime files even when tests run on another OS. */
export function languageFilePath(path: string): string {
  if (typeof path !== 'string' || path.length === 0 || path.length > 240 || isAbsolute(path) || win32.isAbsolute(path)) throw new Error('Firmware paths must be relative to the controller workspace.');
  const clean = path.replace(/\\/g, '/');
  if (clean.split('/').some((part) => !part || part.startsWith('.') || /[<>:"|?*\x00-\x1f]/.test(part) || /[. ]$/.test(part)
    || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part) || /^(?:compile_commands\.json|compile_flags\.txt)$/i.test(part))) {
    throw new Error(`Unsafe firmware path "${path}". Use a relative source path such as main.ino or lib/motor.h.`);
  }
  return clean;
}

function checkPath(root: string, file: string): void {
  const path = relative(root, file);
  if (!path || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)) throw new Error('File would leave the controller workspace.');
  for (let current = file; current !== root; current = dirname(current)) {
    if (existsSync(current) && lstatSync(current).isSymbolicLink()) throw new Error('Symbolic links are not allowed inside a language workspace.');
  }
  if (existsSync(root) && lstatSync(root).isSymbolicLink()) throw new Error('A language workspace cannot be a symbolic link.');
}

function writeChanged(root: string, file: string, text: string): void {
  checkPath(root, file);
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return;
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, text, { encoding: 'utf8', flag: 'wx' });
    renameSync(temporary, file);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}

/** Stable source mirrors for language tools; buildSketch's throwaway build folder is never used. */
export class LanguageWorkspace {
  private databases: CompilationDatabase;
  private pending = new Map<string, Promise<PreparedWorkspace>>();

  constructor(private dataDir: string) {
    this.dataDir = canonicalDirectory(dataDir);
    this.databases = new CompilationDatabase(join(this.dataDir, 'tools'));
  }

  async prepare(project: Project, lookup: ModuleLookup, partId: string): Promise<PreparedWorkspace> {
    if (typeof project.id !== 'string' || !project.id || typeof partId !== 'string' || !partId) throw new Error('Project and controller IDs are required.');
    const sketch = buildSketch(project, lookup, partId);
    if (!/^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+(:[A-Za-z0-9_.=,-]+)?$/.test(sketch.fqbn)) throw new Error('Set a valid controller target (PACKAGE:ARCH:BOARD) before preparing language intelligence.');
    const seen = new Set<string>();
    const files = sketch.files.map((item) => {
      const path = languageFilePath(item.path);
      const key = path.toLowerCase();
      if (seen.has(key)) throw new Error(`Firmware paths collide on Windows: ${path}.`);
      seen.add(key);
      if (typeof item.content !== 'string') throw new Error(`Firmware file ${path} has no source text.`);
      return { path, originalPath: item.path, content: item.content };
    });
    const root = resolve(this.dataDir, 'language', folderId(project.id), folderId(partId), sketch.name);
    const previous = this.pending.get(root);
    const prepared = (previous ? previous.catch(() => undefined) : Promise.resolve()).then(async () => {
      const sources = files.map((item): LanguageFile => {
        const file = resolve(root, item.path);
        return { path: item.originalPath, file, uri: pathToFileURL(file).href, text: item.content };
      });
      // Validate all destinations before writing the first source file.
      checkPath(resolve(this.dataDir), root);
      for (const item of sources) checkPath(root, item.file);
      checkPath(root, join(root, manifest));
      const oldFiles: unknown = existsSync(join(root, manifest)) ? JSON.parse(readFileSync(join(root, manifest), 'utf8')) : [];
      const removed = Array.isArray(oldFiles) ? oldFiles.filter((path): path is string => typeof path === 'string').map(languageFilePath).filter((path) => !seen.has(path.toLowerCase())) : [];
      for (const path of removed) checkPath(root, resolve(root, path));
      for (const item of sources) writeChanged(root, item.file, item.text);
      for (const path of removed) {
        const file = resolve(root, path);
        if (existsSync(file)) unlinkSync(file);
      }
      writeChanged(root, join(root, manifest), JSON.stringify(files.map((item) => item.path)));
      const context = await this.databases.prepare({ ...sketch, files }, root);
      writeChanged(root, join(root, 'compile_commands.json'), JSON.stringify(context.entries, null, 2));
      const contextIdentity = createHash('sha256').update(JSON.stringify(context.entries.map((entry) => [entry.directory, entry.arguments]))).digest('hex');
      return { root, partId, fqbn: sketch.fqbn, files: sources, contextIdentity, mode: context.mode, ...(context.warning ? { warning: context.warning } : {}) };
    });
    this.pending.set(root, prepared);
    try { return await prepared; }
    finally { if (this.pending.get(root) === prepared) this.pending.delete(root); }
  }
}
