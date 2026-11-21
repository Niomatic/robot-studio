import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { applyCommand } from '@core/commands';
import { EXTENSION_ID_RULE, type ExtensionActionInput } from '@core/commands/extensions';
import { EXTENSIONS_FOLDER, EXTENSION_ID, MAX_EXTENSION_BYTES, MAX_EXTENSION_FILES, actionCommand, actionOf, describeAction, extensionFile, extensionOf, extensionTarget, launcherOf, platformOf } from '@core/extensions';
import type { ExtensionConfirm, ExtensionsState, RunState } from '@core/protocol';
import type { ExtensionAction, ExtensionPlatform } from '@core/types';
import { unzip } from '../package/archive';
import { spawnHosted } from '../python/hosted';
import type { RunService } from '../python/RunService';
import type { ProjectStore } from '../store';

/** What an agent gives to make or change an extension: what it is, and the files it brings. */
export interface ExtensionInput {
  id: string;
  title?: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  imageDataUrl?: string | null;
  partId?: string | null;
  controlId?: string | null;
  /** Where it runs (brief 174): desktop when left out. */
  platform?: ExtensionPlatform | null;
  actions?: ExtensionActionInput[];
  /** Files to add or replace: their text given here, or copied from a file on this computer. */
  files?: { path: string; text?: string; from?: string }[];
  /** A folder on this computer: every file in it is taken in, at its path inside the folder. */
  folder?: string;
  /** A zip on this computer, unpacked into the extension. */
  archive?: string;
  /** Files of the extension to delete. */
  removeFiles?: string[];
}

/** A file on its way into an extension: its bytes, or where it is copied from. */
type Source = { bytes: Uint8Array } | { from: string; size: number };

/** A batch script reads its arguments again as commands: it is given plain ones only. */
const PLAIN = /^[^"%^&|<>!]*$/;

/**
 * The extensions of the open project (brief 133) on disk and running: takes in the files an agent
 * brings — single files, a folder, a zip — into `extensions/<id>/` of the project folder, says what
 * is there, and starts what a button names, once the person has allowed that extension on this
 * computer. What an extension *is* (title, buttons, list of files) is project data, changed by
 * commands; this service is the only one that touches its files.
 */
export class ExtensionService {
  /** The folder of every extension the person allowed to run on this computer. */
  private trusted: Set<string>;

  /** `open` opens a file with the computer's own app for it; absent without a desktop. */
  constructor(private store: ProjectStore, private runs: RunService, private dataDir: string, private open?: (path: string) => void) {
    let saved: unknown;
    try {
      saved = JSON.parse(readFileSync(this.trustFile, 'utf8')).trusted;
    } catch {
      /* nothing was allowed yet */
    }
    this.trusted = new Set(Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : []);
  }

  private get trustFile(): string {
    return join(this.dataDir, 'trusted-extensions.json');
  }

  /** The folder of an extension in the open project. */
  dir(id: string): string {
    return join(this.store.folderPath, EXTENSIONS_FOLDER, id);
  }

  /**
   * What the person's yes is remembered by: the extension's folder, not the project's id — a project that comes
   * back from somebody else as an archive is unpacked into a folder of its own, and is asked about again.
   */
  private key(id: string): string {
    return this.dir(id);
  }

  /** A Git checkout can replace code at the same trusted path. */
  revokeProjectTrust(): void {
    const canonical = (path: string) => {
      let location = resolve(path);
      try { location = realpathSync(location); } catch { /* the path can have been removed */ }
      return process.platform === 'win32' ? location.toLowerCase() : location;
    };
    const current = canonical(this.store.folderPath);
    const kept = [...this.trusted].filter((key) => canonical(dirname(dirname(key))) !== current);
    if (kept.length === this.trusted.size) return;
    writeFileSync(this.trustFile, JSON.stringify({ trusted: kept }, null, 2));
    this.trusted = new Set(kept);
  }

  state(): ExtensionsState {
    const items: ExtensionsState['items'] = {};
    for (const extension of this.store.project.extensions ?? []) {
      let bytes = 0;
      const missing: string[] = [];
      for (const file of extension.files) {
        try {
          bytes += statSync(join(this.dir(extension.id), file)).size;
        } catch {
          missing.push(file);
        }
      }
      items[extension.id] = { bytes, missing, trusted: this.trusted.has(this.key(extension.id)) };
    }
    return { folder: join(this.store.folderPath, EXTENSIONS_FOLDER), items, canOpen: !!this.open };
  }

  /** Every extension as an agent reads it: what it is, its files with their sizes, and what each button starts. */
  list(): Record<string, unknown>[] {
    const { project } = this.store;
    const { items } = this.state();
    return (project.extensions ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      ...(e.description ? { description: e.description } : {}),
      ...(e.icon ? { icon: e.icon } : {}),
      ...(e.color ? { color: e.color } : {}),
      hasPicture: !!e.imageDataUrl,
      ...(extensionTarget(project, e) ? { for: extensionTarget(project, e), partId: e.partId, controlId: e.controlId } : {}),
      platform: platformOf(e),
      folder: this.dir(e.id),
      bytes: items[e.id].bytes,
      files: e.files,
      ...(items[e.id].missing.length ? { missing: items[e.id].missing } : {}),
      buttons: e.actions.map((a) => ({ id: a.id, label: a.label, ...(a.detail ? { detail: a.detail } : {}), ...(a.role ? { role: a.role } : {}), kind: a.kind, starts: actionCommand(a), does: describeAction(project, a) })),
      allowedToRun: items[e.id].trusted,
    }));
  }

  /** A path an agent names on this computer: absolute, and there. */
  private local(path: string, what: string): string {
    if (typeof path !== 'string' || !isAbsolute(path)) throw new Error(`${what} must be an absolute path on this computer.`);
    if (!existsSync(path)) throw new Error(`${what} was not found: ${path}`);
    return path;
  }

  /** The files an input brings, by their path inside the extension; a later source replaces an earlier one. */
  private gather(input: ExtensionInput): Map<string, Source> {
    const out = new Map<string, Source>();
    const take = (path: string, source: Source) => {
      out.set(extensionFile(input.id, path), source);
      if (out.size > MAX_EXTENSION_FILES) throw new Error(`An extension holds at most ${MAX_EXTENSION_FILES} files: give what it needs to run, not what it is built from (no node_modules, .git or build output).`);
    };
    if (input.archive !== undefined) {
      const files = unzip(readFileSync(this.local(input.archive, 'archive')));
      const names = Object.keys(files);
      // An archive that is one folder is that folder's content (what "Send to → Compressed folder" makes).
      const top = names[0]?.split('/')[0];
      const prefix = names.length > 0 && names.every((n) => n.startsWith(`${top}/`)) ? `${top}/` : '';
      for (const name of names) take(name.slice(prefix.length), { bytes: files[name] });
    }
    if (input.folder !== undefined) {
      const root = this.local(input.folder, 'folder');
      if (!statSync(root).isDirectory()) throw new Error(`folder is not a folder: ${root}`);
      const walk = (under: string) => {
        for (const entry of readdirSync(join(root, under), { withFileTypes: true })) {
          const path = `${under}${entry.name}`;
          if (entry.isDirectory()) walk(`${path}/`);
          else if (entry.isFile()) take(path, { from: join(root, path), size: statSync(join(root, path)).size });
        }
      };
      walk('');
    }
    for (const file of input.files ?? []) {
      if ((file.text === undefined) === (file.from === undefined)) throw new Error(`Give the file "${file.path}" its text, or "from": the path of a file on this computer — one of the two.`);
      if (file.text !== undefined) take(file.path, { bytes: Buffer.from(file.text, 'utf8') });
      else {
        const from = this.local(file.from!, `from (of "${file.path}")`);
        if (!statSync(from).isFile()) throw new Error(`from (of "${file.path}") is not a file: ${from}`);
        take(file.path, { from, size: statSync(from).size });
      }
    }
    return out;
  }

  /**
   * Makes or changes an extension: checks everything first, then puts its files into the project folder,
   * then records it in the project. Files are added or replaced; `removeFiles` deletes.
   */
  put(input: ExtensionInput, origin: string): Record<string, unknown> {
    if (typeof input?.id !== 'string' || !EXTENSION_ID.test(input.id)) throw new Error(EXTENSION_ID_RULE);
    const { id, files: _files, folder: _folder, archive: _archive, removeFiles = [], ...meta } = input;
    const dir = this.dir(id);
    const incoming = this.gather(input);
    const existing = this.store.project.extensions?.find((e) => e.id === id)?.files ?? [];
    for (const file of removeFiles) {
      if (!existing.includes(file)) throw new Error(`${id} has no file "${file}" to remove. Its files: ${existing.slice(0, 30).join(', ') || 'none'}.`);
      if (incoming.has(file)) throw new Error(`"${file}" is both given and removed.`);
    }
    const files = [...new Set([...existing, ...incoming.keys()])].filter((f) => !removeFiles.includes(f));
    const size = (file: string) => {
      const source = incoming.get(file);
      if (source) return 'bytes' in source ? source.bytes.length : source.size;
      return existsSync(join(dir, file)) ? statSync(join(dir, file)).size : 0;
    };
    const bytes = files.reduce((n, f) => n + size(f), 0);
    const others = Object.entries(this.state().items).reduce((n, [other, facts]) => n + (other === id ? 0 : facts.bytes), 0);
    if (bytes + others > MAX_EXTENSION_BYTES) throw new Error(`The extensions of this project would hold ${Math.round((bytes + others) / 1024 / 1024)} MB; together they hold at most ${MAX_EXTENSION_BYTES / 1024 / 1024} MB, because the whole project is exported as one zip that must open again. Keep a large image outside the project and let the extension fetch or build it.`);

    const command = { type: 'extension.set' as const, id, ...meta, ...(incoming.size || removeFiles.length ? { files } : {}) };
    // Checked as the project would take it, before a single file is written.
    applyCommand(this.store.project, command, this.store.libraryLookup);

    for (const [file, source] of incoming) {
      const target = join(dir, file);
      mkdirSync(dirname(target), { recursive: true });
      if ('bytes' in source) {
        writeFileSync(`${target}.tmp`, source.bytes);
        renameSync(`${target}.tmp`, target);
      } else if (resolve(source.from) !== resolve(target)) copyFileSync(source.from, target); // an agent may have built it in place
    }
    for (const file of removeFiles) rmSync(join(dir, file), { force: true });
    if (removeFiles.length) tidy(dir);
    return { ...this.store.dispatch(command, origin), folder: dir, bytes, written: incoming.size, files };
  }

  /** Takes an extension out of the project. Its files stay in the project folder (Undo brings it back whole) unless `deleteFiles`. */
  remove(ref: string, deleteFiles: boolean, origin: string): Record<string, unknown> {
    const extension = extensionOf(this.store.project, ref);
    const dir = this.dir(extension.id);
    const result = this.store.dispatch({ type: 'extension.remove', id: extension.id }, origin);
    if (deleteFiles) {
      for (const file of extension.files) rmSync(join(dir, file), { force: true });
      tidy(dir);
    }
    return { ...result, folder: dir, filesOnDisk: deleteFiles ? 'deleted' : extension.files.length ? 'kept: Undo brings the extension back with them' : 'none' };
  }

  /** The folder of an extension, when it is on disk: what the window may open. */
  folderOf(ref: string): string {
    const dir = this.dir(extensionOf(this.store.project, ref).id);
    if (!existsSync(dir)) throw new Error('This extension has no files on this computer.');
    return dir;
  }

  /**
   * Presses a button. The first time an extension is run on this computer the person is asked: `allow` true is
   * their yes in the window, remembered, after which it starts at once; 'once' is a yes for this press only (the
   * approval an agent was given, which may have been a standing one).
   */
  async run(ref: string, actionId: string | undefined, allow: boolean | 'once' = false): Promise<RunState | ExtensionConfirm | { opened: string }> {
    const { project } = this.store;
    const revision = this.store.rev;
    const extension = extensionOf(project, ref);
    const action = actionOf(extension, actionId);
    const dir = this.dir(extension.id);
    if (!this.trusted.has(this.key(extension.id))) {
      if (!allow) return { confirm: true, title: extension.title, label: action.label, does: describeAction(project, action), command: actionCommand(action), folder: dir };
      if (allow === true) {
        this.trusted.add(this.key(extension.id));
        writeFileSync(this.trustFile, JSON.stringify({ trusted: [...this.trusted] }, null, 2));
      }
    }
    if (action.kind === 'code') return this.runs.run(action.partId, action.path);
    const file = join(dir, action.file);
    if (!existsSync(file)) throw new Error(`${action.file} is not in ${dir}: the file this button starts is missing. Give it again (set_extension), or take the button away.`);
    if (action.kind === 'open') {
      if (!this.open) throw new Error(`Opening a file needs the desktop app. The file is here: ${file}`);
      this.open(file);
      return { opened: file };
    }
    const [command, args, env] = await this.launcher(action, file);
    if (this.store.rev !== revision) throw new Error('The project changed before the extension started. Review it and try again.');
    return this.runs.launch({ extension: extension.id, action: action.id, label: `${extension.title} · ${action.label}` }, `${actionCommand(action)}   (in ${dir})\n`, () =>
      spawnHosted(command, args, { cwd: dir, env: { ...process.env, ...env, ROBOT_STUDIO_PROJECT: this.store.folderPath } }),
    );
  }

  /** The program that starts a file, its arguments, and what it needs in its environment. */
  private async launcher(action: Extract<ExtensionAction, { kind: 'run' }>, file: string): Promise<[string, string[], Record<string, string>]> {
    const args = action.args ?? [];
    switch (launcherOf(action.file)) {
      case 'python': {
        const { interpreter, env } = await this.runs.requireInterpreter();
        return [interpreter.path, ['-u', action.file, ...args], { ...env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' }];
      }
      case 'node':
        // Robot Studio's own JavaScript engine: nothing to install. (In the desktop app that is Electron, told to behave as Node.)
        return [process.execPath, [action.file, ...args], { ELECTRON_RUN_AS_NODE: '1' }];
      case 'batch':
        if (process.platform !== 'win32') throw new Error(`${action.file} is a Windows batch script; this computer is not Windows.`);
        if (!args.every((a) => PLAIN.test(a))) throw new Error(`A batch script is given plain arguments only (none of " % ^ & | < > !). Start ${action.file} without them, or use a Python or JavaScript file.`);
        return [file, args, {}];
      case 'powershell':
        return [process.platform === 'win32' ? 'powershell.exe' : 'pwsh', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file, ...args], {}];
      case 'shell':
        return ['sh', [action.file, ...args], {}];
      default:
        return [file, args, {}];
    }
  }
}

/** Removes the folders under `dir` that hold nothing any more, and `dir` itself when it is empty. */
function tidy(dir: string): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) if (entry.isDirectory()) tidy(join(dir, entry.name));
  if (!readdirSync(dir).length) rmdirSync(dir);
}
