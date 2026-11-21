import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, watch, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { BUILTIN_CATALOG } from '@core/catalog';
import { schematicNavigation } from '@core/schematicView';
import { pcbViewState } from '@core/pcbView';
import { applyCommand, type Command } from '@core/commands';
import { isRunCommand } from '@core/commands/ai';
import { isAnnotationCommand } from '@core/commands/annotations';
import { isTextFile } from '@core/extensions';
import { groupViews } from '@core/groups';
import { DEFAULT_ROBOT_VIEW, robotView } from '@core/robotView';
import type { Settings } from '@core/settings';
import { checkPath, MANIFEST_NAME, packProject, toJson, type Package, type PackageListing } from '@core/package';
import { libraryModule } from '@core/library';
import { createProject, makeLookup, newId, normalizeModule, normalizeProject } from '@core/project';
import type { LibraryError, ProjectState } from '@core/protocol';
import { shared } from '@core/share';
import { applyChanges, changesBetween, HistoryConflict, scopeName, scopeOfCommand, type HistoryScope } from '@core/history';
import type { ActivityEntry, ModuleDef, ModuleLookup, Project, UiState } from '@core/types';
import { zip } from './package/archive';
import { packageEntryOnDisk, type PackageEntryKind } from './package/entryPath';
import { PackageFolder } from './package/PackageFolder';
import { locateProject, newFolder, projectFile, stamp } from './package/locate';
import { capturePackageSnapshot, readSavedPackage } from './package/snapshot';
import { updateSectionViews } from './sectionView';

const HISTORY_LIMIT = 200;

/** A change in a place's history (brief 191): the project before and after it, and when it was made and taken back. */
interface HistoryEntry { scope: HistoryScope; seq: number; before: Project; after: Project; undoneAt?: number }
const ACTIVITY_LIMIT = 300;
const SAVE_DELAY_MS = 350;
/** Consecutive edits of the same firmware file within this window share one undo step. */
const COALESCE_MS = 4000;
/** A file of an extension is read as text for a person or an agent up to this size. */
const MAX_TEXT_BYTES = 2 * 1024 * 1024;

/**
 * The single owner of the live project. Everything — the UI over WebSocket and agents
 * over MCP — reads and mutates the project through this object.
 *
 * Events: "project" (origin), "catalog", "activity" (entry), "ui" (state, origin).
 *
 * On disk the project is a package: a folder of standard files and the manifest that
 * names them (docs/project-format.md). `filePath` is that manifest.
 */
export class ProjectStore extends EventEmitter {
  project: Project;
  rev = 0;
  /** Counts the changes of the catalogue ("catalog" events): what is worked out from module definitions is kept until it moves. */
  catalogVersion = 0;
  filePath: string;
  /** Who writes the package, as its manifest says: the app and its version. */
  generator = 'Robot Studio';
  library: ModuleDef[] = [];
  libraryErrors: LibraryError[] = [];
  /** Parts the added library packages list one by one (src/server/library); the parts they make are not listed anywhere. */
  packageModules: ModuleDef[] = [];
  /** Standard parts the open project brought in its own library that this app does not have. */
  carried: ModuleDef[] = [];
  ui: UiState = { workspace: 'assembly', selection: [], focus: null, playing: null, theme: 'dark', groups: {}, robotView: DEFAULT_ROBOT_VIEW, sectionViews: {} };
  activity: ActivityEntry[] = [];

  /** True when nothing had ever been saved in this data folder: a first run. */
  readonly fresh: boolean;
  readonly projectsDir: string;
  readonly libraryDir: string;

  // A history for each place (brief 191): what was changed there, as the project before and after; taken back there alone.
  private undoStacks = new Map<HistoryScope, HistoryEntry[]>();
  private redoStacks = new Map<HistoryScope, HistoryEntry[]>();
  private seq = 0;
  private coalesce: { key: string; at: number } | null = null;
  private saveTimer: NodeJS.Timeout | null = null;
  private dirty = false;
  private recoveryPending = false;
  private folder: PackageFolder;
  private packed: { rev: number; pkg: Package } | null = null;
  private keepVersionBytes = false;
  private libraryMap = new Map<string, ModuleDef>();
  private activitySeq = 0;
  private libraryTimer: NodeJS.Timeout | null = null;

  constructor(readonly dataDir: string) {
    super();
    this.on('catalog', () => { this.catalogVersion++; });
    this.projectsDir = join(dataDir, 'projects');
    this.libraryDir = join(dataDir, 'library');
    mkdirSync(this.projectsDir, { recursive: true });
    mkdirSync(this.libraryDir, { recursive: true });
    this.loadLibrary();
    this.watchLibrary();

    const state = this.readState();
    if (state.theme === 'light') this.ui = { ...this.ui, theme: 'light' };
    this.ui.robotView = robotView(DEFAULT_ROBOT_VIEW, state.robotView);
    // The project that was open last; else the one an unnamed project is kept in (a single file, before packages).
    // A manifest remembered by one of its names is found by the other, should its folder have renamed it since (format 2026-11-18).
    const candidate = [state.lastFile, join(this.projectsDir, 'untitled-robot', MANIFEST_NAME), join(this.projectsDir, 'autosave.rsproj')]
      .map((p) => p && projectFile(p))
      .find((p): p is string => !!p && existsSync(p));
    let opened: ReturnType<ProjectStore['load']> | null = null;
    try {
      if (candidate) opened = this.load(candidate);
    } catch (e) {
      console.error(`[robot-studio] could not open ${candidate}:`, (e as Error).message);
    }
    this.fresh = !candidate && !state.lastFile;
    // A project that could not be read is never the folder an empty one is saved into.
    this.folder = opened?.folder ?? new PackageFolder(join(this.projectsDir, candidate ? `recovered-${stamp()}` : 'untitled-robot'));
    this.filePath = this.folder.manifestPath;
    this.project = opened?.project ?? createProject();
    this.keepVersionBytes = !!opened && !opened.converted && this.hasVersionRepository(this.folder.dir);
    this.carry(opened?.carried ?? []);
    this.ui.pcbView = pcbViewState(this.project);
    // A project that could not be read: the folder its stand-in is saved in is not remembered until something is saved there.
    this.recoveryPending = !opened && !!candidate;
    if (opened?.converted) {
      // A project from before packages, or a package whose manifest has its old name: its folder is written now, and is the one remembered.
      this.dirty = true;
      this.flush();
      this.writeState();
    }
  }

  // ───────────── catalog ─────────────

  get catalog(): ModuleDef[] {
    // A part of the person's own library takes the place of a package's part of the same id: an id is listed once.
    const own = new Set(this.library.map((m) => m.id));
    return [...BUILTIN_CATALOG, ...this.packageModules.filter((m) => !own.has(m.id)), ...this.library, ...this.carried];
  }

  /** Shared library lookup (built-in + user library), without project-local modules. */
  readonly libraryLookup: ModuleLookup = (id) => this.libraryMap.get(id);

  /** Full lookup for the current project. */
  get lookup(): ModuleLookup {
    return makeLookup(this.project, this.libraryLookup);
  }

  private loadLibrary(): void {
    const modules: ModuleDef[] = [];
    const errors: LibraryError[] = [];
    const builtinIds = new Set(BUILTIN_CATALOG.map((m) => m.id));
    let files: string[] = [];
    try {
      files = readdirSync(this.libraryDir).filter((f) => f.toLowerCase().endsWith('.json')).sort();
    } catch {
      /* directory unreadable: treated as empty */
    }
    for (const file of files) {
      try {
        const raw = JSON.parse(readFileSync(join(this.libraryDir, file), 'utf8'));
        const list: unknown[] = Array.isArray(raw) ? raw : Array.isArray(raw?.modules) ? raw.modules : [raw];
        for (const item of list) {
          const def = normalizeModule(item, 'library');
          if (builtinIds.has(def.id)) throw new Error(`id "${def.id}" is already used by a built-in module`);
          if (modules.some((m) => m.id === def.id)) throw new Error(`id "${def.id}" is defined twice in the library`);
          modules.push(def);
        }
      } catch (e) {
        errors.push({ file, error: (e as Error).message });
      }
    }
    this.library = modules;
    this.libraryErrors = errors;
    this.carry(this.carried);
  }

  /**
   * Takes in the standard parts a project brought in its own library. Robot Studio's library
   * is live: a part it has under the same id is its own; only the others are the project's.
   */
  private carry(modules: ModuleDef[]): void {
    const own = new Map([...this.packageModules, ...this.library, ...BUILTIN_CATALOG].map((m) => [m.id, m]));
    // A part the standard libraries make — a board component, a bearing — is the app's own too, whatever copy a package carries.
    this.carried = modules.filter((m) => !own.has(m.id) && !libraryModule(m.id));
    this.libraryMap = new Map([...own, ...this.carried.map((m): [string, ModuleDef] => [m.id, m])]);
    this.packed = null;
  }

  private watchLibrary(): void {
    try {
      const watcher = watch(this.libraryDir, () => {
        if (this.libraryTimer) clearTimeout(this.libraryTimer);
        this.libraryTimer = setTimeout(() => {
          this.loadLibrary();
          this.emit('catalog');
        }, 250);
      });
      watcher.on('error', () => undefined);
      watcher.unref?.();
    } catch {
      /* watching is a convenience; the library still loads at start-up */
    }
  }

  /** The parts the added library packages list: they join the catalogue for every project. */
  setPackageModules(modules: ModuleDef[]): void {
    this.packageModules = modules;
    this.carry(this.carried);
    this.emit('catalog');
  }

  /** Keeps parts for the open project that the libraries are about to lose: it carries them itself from now on, as it does in its package. */
  carryAlso(modules: ModuleDef[]): void {
    this.carry([...this.carried, ...modules.filter((m) => !this.carried.some((have) => have.id === m.id))]);
    this.emit('catalog');
  }

  /** Saves a module into the user library so every project can use it. */
  defineLibraryModule(raw: unknown): ModuleDef {
    const def = normalizeModule(raw, 'library');
    if (BUILTIN_CATALOG.some((m) => m.id === def.id)) throw new Error(`Module id "${def.id}" is already used by a built-in module. Pick another id.`);
    const { source: _source, ...json } = def;
    writeFileSync(join(this.libraryDir, `${def.id}.json`), JSON.stringify(json, null, 2), 'utf8');
    this.loadLibrary();
    this.emit('catalog');
    return def;
  }

  /**
   * Takes a module out of the user library (brief 170): the file define_module wrote for it. A module written by hand among others
   * in a file of the person's own is left to them, and said so.
   */
  removeLibraryModule(id: string): void {
    if (!this.library.some((m) => m.id === id)) throw new Error(`"${id}" is not in the user library.`);
    const file = join(this.libraryDir, `${id}.json`);
    let raw: unknown;
    try { raw = JSON.parse(readFileSync(file, 'utf8')); } catch { raw = null; }
    if (!raw || typeof raw !== 'object' || (raw as { id?: unknown }).id !== id) throw new Error(`"${id}" is defined in a library file together with other modules; edit that file in ${this.libraryDir}.`);
    rmSync(file);
    this.loadLibrary();
    this.emit('catalog');
  }

  // ───────────── state ─────────────

  get state(): ProjectState {
    const history: ProjectState['history'] = {};
    for (const [scope, stack] of this.undoStacks) if (stack.length) history[scope] = { undo: stack.length, redo: 0 };
    for (const [scope, stack] of this.redoStacks) if (stack.length) history[scope] = { undo: history[scope]?.undo ?? 0, redo: stack.length };
    const counts = Object.values(history);
    return { project: this.project, rev: this.rev, canUndo: counts.some((count) => count.undo > 0), canRedo: counts.some((count) => count.redo > 0), history, filePath: this.filePath };
  }

  /**
   * A change, kept in the history of the place it was made in (brief 191): the window says which; an agent's or a service's goes
   * to the place that works on what it changes.
   */
  dispatch(cmd: Command, origin: string, scope: HistoryScope = scopeOfCommand(cmd)): Record<string, unknown> {
    // A note for the agent is a message, not a change of the design (brief 204): no place's Undo takes it back or brings it again.
    if (isAnnotationCommand(cmd) || isRunCommand(cmd)) return this.amend(cmd, origin);
    const { project, result } = applyCommand(this.project, cmd, this.libraryLookup);
    // Typing in one file, or nudging the same joints, is one undo step.
    const key = cmd.type === 'firmware.write' ? `${scope}:${origin}:${cmd.partId}:${cmd.path}` : cmd.type === 'joint.move' ? `${scope}:${origin}:joints:${Object.keys(cmd.values).sort().join(',')}` : null;
    const now = Date.now(), stack = this.stackOf(this.undoStacks, scope), top = stack.at(-1);
    const merge = key !== null && this.coalesce?.key === key && now - this.coalesce.at < COALESCE_MS && !!top;
    // In the history before the windows are told of the change, so that their Undo counts it.
    const entry: HistoryEntry = merge ? top! : { scope, seq: ++this.seq, before: this.project, after: this.project };
    if (!merge) { stack.push(entry); if (stack.length > HISTORY_LIMIT) stack.shift(); }
    this.coalesce = key ? { key, at: now } : null;
    this.redoStacks.set(scope, []);
    this.commit(project, origin);
    entry.after = this.project;
    return result;
  }

  /**
   * A change the design makes of itself — a board in the robot brought up to its PCB (brief 181) — is no step of
   * its own: Undo goes back past it, to the edit that caused it, and what could be redone stays.
   */
  amend(cmd: Command, origin: string): Record<string, unknown> {
    const { project, result } = applyCommand(this.project, cmd, this.libraryLookup);
    this.coalesce = null;
    this.commit(project, origin);
    return result;
  }

  /**
   * Takes back the last change of a place (brief 191) — of any place when none is named, the latest. When other places changed the
   * project since, only what that change touched goes back; when one of them changed the same thing again, it is refused, named.
   */
  undo(origin: string, scope?: HistoryScope): boolean {
    const entry = this.latest(this.undoStacks, scope);
    if (!entry) return false;
    const was = this.project, next = was === entry.after ? entry.before : this.across(entry, true);
    this.undoStacks.get(entry.scope)!.pop();
    entry.undoneAt = ++this.seq;
    this.stackOf(this.redoStacks, entry.scope).push(entry);
    this.coalesce = null;
    this.commit(next, origin);
    // The change as it now stands, on top of what other places did: the two ends differ by it alone.
    entry.before = this.project; entry.after = was;
    return true;
  }

  redo(origin: string, scope?: HistoryScope): boolean {
    const entry = scope === undefined
      ? [...this.redoStacks.values()].map((stack) => stack.at(-1)).filter((item): item is HistoryEntry => !!item).sort((a, b) => (b.undoneAt ?? 0) - (a.undoneAt ?? 0))[0]
      : this.redoStacks.get(scope)?.at(-1);
    if (!entry) return false;
    const was = this.project, next = was === entry.before ? entry.after : this.across(entry, false);
    this.redoStacks.get(entry.scope)!.pop();
    this.stackOf(this.undoStacks, entry.scope).push(entry);
    this.coalesce = null;
    this.commit(next, origin);
    entry.before = was; entry.after = this.project;
    return true;
  }

  /** A change taken back (or made again) on top of what other places did since; refused, with whose change is in the way. */
  private across(entry: HistoryEntry, back: boolean): Project {
    try {
      return applyChanges(this.project, changesBetween(entry.before, entry.after), back);
    } catch (error) {
      if (!(error instanceof HistoryConflict)) throw error;
      const later = [...this.undoStacks.values()].flat().filter((other) => other.scope !== entry.scope && other.seq > entry.seq).sort((a, b) => b.seq - a.seq)[0];
      throw new Error(`${back ? 'Undo' : 'Redo'} in ${scopeName(entry.scope)}: what that change touched was changed again${later ? ` in ${scopeName(later.scope)}` : ''} since. ${later ? `Undo there first.` : 'It cannot be taken back alone.'}`);
    }
  }

  private stackOf(stacks: Map<HistoryScope, HistoryEntry[]>, scope: HistoryScope): HistoryEntry[] {
    let stack = stacks.get(scope);
    if (!stack) stacks.set(scope, stack = []);
    return stack;
  }

  private latest(stacks: Map<HistoryScope, HistoryEntry[]>, scope?: HistoryScope): HistoryEntry | undefined {
    if (scope !== undefined) return stacks.get(scope)?.at(-1);
    return [...stacks.values()].map((stack) => stack.at(-1)).filter((item): item is HistoryEntry => !!item).sort((a, b) => b.seq - a.seq)[0];
  }

  private commit(project: Project, origin: string): void {
    this.keepVersionBytes = false;
    // Told with the objects of the project before wherever nothing changed (core/share.ts): what compares by identity —
    // an analysis that keeps its answer while its inputs are the same objects — then sees only what really changed.
    this.project = shared(this.project, project);
    this.rev++;
    // Selection and focus may point at things that no longer exist.
    const ids = new Set(project.parts.map((p) => p.id));
    if (this.ui.selection.some((id) => !ids.has(id))) this.ui = { ...this.ui, selection: this.ui.selection.filter((id) => ids.has(id)) };
    if (this.ui.focus && !project.assemblies.some((a) => a.id === this.ui.focus)) this.ui = { ...this.ui, focus: null };
    this.ui = { ...this.ui, ...schematicNavigation(project, this.ui) };
    this.ui.pcbView = pcbViewState(project, this.ui.pcbView, undefined, this.ui.boardId ?? undefined);
    this.scheduleSave();
    this.emit('project', origin);
  }

  // ───────────── the package on disk ─────────────

  /** Reads the project a path names — its manifest, its folder, an exported archive, a file from before packages — without opening it. */
  private load(path: string): { folder: PackageFolder; project: Project; carried: ModuleDef[]; converted: boolean } {
    const at = locateProject(path, this.projectsDir);
    const folder = new PackageFolder(at.dir);
    if (at.legacy !== undefined) return { folder, project: normalizeProject(at.legacy), carried: [], converted: true };
    let read: ReturnType<PackageFolder['read']>;
    try {
      read = folder.read();
    } catch (e) {
      // An archive that was not a whole project leaves nothing behind.
      if (at.unpacked) rmSync(at.dir, { recursive: true, force: true });
      throw e;
    }
    if (read.missing.length) console.error(`[robot-studio] ${at.dir} lists models that are not there (the parts made from them cannot be rebuilt): ${read.missing.join(', ')}`);
    const carried: ModuleDef[] = [];
    for (const raw of read.library) {
      try {
        carried.push(normalizeModule(raw, 'library'));
      } catch (e) {
        console.error(`[robot-studio] a library part of ${at.dir} was left out:`, (e as Error).message);
      }
    }
    return { folder, project: normalizeProject(read.project), carried, converted: folder.oldManifest };
  }

  private readState(): { lastFile?: string; theme?: string; robotView?: unknown } {
    try {
      return JSON.parse(readFileSync(join(this.dataDir, 'state.json'), 'utf8'));
    } catch {
      return {};
    }
  }

  private writeState(): void {
    try {
      const state = { ...this.readState(), ...(!this.recoveryPending ? { lastFile: this.filePath } : {}), theme: this.ui.theme, robotView: this.ui.robotView };
      writeFileSync(join(this.dataDir, 'state.json'), JSON.stringify(state, null, 2), 'utf8');
    } catch {
      /* non-fatal */
    }
  }

  private scheduleSave(): void {
    this.dirty = true;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), SAVE_DELAY_MS);
  }

  /** The project as the files of its package, with a copy of every standard part it uses. Worked out once per change. */
  private pack(): Package {
    if (this.packed?.rev !== this.rev) {
      const used = new Set(this.project.parts.map((p) => p.moduleId));
      const standard = [...used].flatMap((id) => (this.libraryMap.has(id) ? [] : libraryModule(id) ?? []));
      const library = [...[...this.libraryMap.values()].filter((m) => used.has(m.id) || this.carried.includes(m)), ...standard];
      this.packed = { rev: this.rev, pkg: packProject({ project: this.project, library, generator: this.generator }) };
    }
    return this.packed.pkg;
  }

  /** Writes the project to disk now: the files of its package that changed. */
  flush(throwOnError = false): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.dirty) return;
    try {
      this.folder.write(this.pack(), (name) => this.asset(name));
      this.dirty = false;
      if (this.recoveryPending) {
        this.recoveryPending = false;
        this.writeState();
      }
    } catch (e) {
      if (throwOnError) throw e;
      console.error('[robot-studio] autosave failed:', (e as Error).message);
    }
  }

  /** The folder the project is saved in. */
  get folderPath(): string {
    return this.folder.dir;
  }

  /** Where an imported model (a STEP file) is, by the name features use: in the project's package, or in the store older projects kept them in. */
  private assetPath(name: string): string | null {
    const old = join(this.dataDir, 'assets', basename(name));
    return this.folder.assetPath(name) ?? (existsSync(old) ? old : null);
  }

  /** An imported model of the project; null when it is nowhere to be found. */
  asset(name: string): Uint8Array | null {
    const file = this.assetPath(name);
    return file ? readFileSync(file) : null;
  }

  /** Keeps an imported model with the project. */
  putAsset(name: string, bytes: Uint8Array): void {
    this.folder.putAsset(name, bytes);
  }

  /** The package as the Project place lists it: every file, the manifest first, with its size. */
  listing(): PackageListing {
    const { manifest, texts, binaries } = this.pack();
    const size = ({ path, holds }: Package['manifest']['files'][number]) => {
      if (path in texts) return Buffer.byteLength(texts[path]);
      if (path in binaries) return binaries[path].length;
      const file = holds === 'file' ? this.folder.filePath(path) : this.assetPath(path);
      return file && existsSync(file) ? statSync(file).size : 0;
    };
    return {
      folder: this.folder.dir,
      files: [
        { path: MANIFEST_NAME, holds: 'project', kind: 'manifest', title: manifest.project.name, summary: 'What this project is, and where everything is', bytes: Buffer.byteLength(toJson(manifest)) },
        ...manifest.files.map((entry) => ({ ...entry, bytes: size(entry) })),
      ],
    };
  }

  /** The saved path for an Explorer row in the current package. */
  revealEntryPath(value: unknown, kind: PackageEntryKind): string {
    const path = kind === 'folder' && value === '' ? '' : checkPath(value);
    const { files } = this.pack().manifest;
    const owned = kind === 'file'
      ? path === MANIFEST_NAME || files.some((file) => file.path === path)
      : path === '' || files.some((file) => file.path.startsWith(`${path}/`));
    if (!owned) throw new Error('This item is no longer in the current project.');

    const saved = packageEntryOnDisk(this.folder.dir, path, kind);
    if (saved) return saved;
    this.ensureVersionFolder();
    this.flush(true);
    const updated = packageEntryOnDisk(this.folder.dir, path, kind);
    if (!updated) throw new Error('This project item is missing on disk.');
    return updated;
  }

  /** The text of one file of the package, as it would be saved now; null for a file that is not text. */
  fileText(path: string): string | null {
    const { manifest, texts } = this.pack();
    if (path === MANIFEST_NAME) return toJson(manifest);
    const entry = manifest.files.find((f) => f.path === path);
    if (!entry) throw new Error(`"${path}" is not a file of this project.`);
    if (entry.holds !== 'file') return texts[path] ?? null;
    // A file of an extension is on disk as it is: read when it is text of a size worth reading.
    const file = this.folder.filePath(path);
    return isTextFile(path) && existsSync(file) && statSync(file).size <= MAX_TEXT_BYTES ? readFileSync(file, 'utf8') : null;
  }

  /** Captures the package at the current revision, including edits waiting for autosave. */
  versionSnapshot(directory?: string): ReadonlyMap<string, Uint8Array> {
    if (this.keepVersionBytes) return readSavedPackage(this.folder.dir, directory);
    return capturePackageSnapshot(this.pack(), this.folder.dir, join(this.dataDir, 'assets'), directory);
  }

  private hasVersionRepository(folder: string): boolean {
    return existsSync(join(folder, '.robotstudio', 'versions.git', 'HEAD'));
  }

  /** Explicitly enabling version history also saves a project that has never been written. */
  ensureVersionFolder(): void {
    if (existsSync(this.filePath)) return;
    this.dirty = true;
    this.flush(true);
    if (!existsSync(this.filePath)) throw new Error('The project manifest could not be saved.');
  }

  /** Writes the whole project as one file (a .robotstudio file, a plain zip inside): the package, with its assets. */
  exportArchive(path: string): { path: string; bytes: number; files: number; missing: string[] } {
    this.flush();
    const { manifest, texts, binaries } = this.pack();
    const files: Record<string, Uint8Array> = { [MANIFEST_NAME]: Buffer.from(toJson(manifest)) };
    const missing: string[] = [];
    for (const entry of manifest.files) {
      const kept = entry.holds === 'file' ? this.folder.filePath(entry.path) : null;
      const bytes = entry.path in texts ? Buffer.from(texts[entry.path]) : binaries[entry.path] ?? (kept ? (existsSync(kept) ? readFileSync(kept) : null) : this.asset(entry.path));
      if (bytes) files[entry.path] = bytes;
      else missing.push(entry.path);
    }
    const data = zip(files);
    writeFileSync(path, data);
    return { path, bytes: data.length, files: Object.keys(files).length, missing };
  }

  private replaceProject(project: Project, folder: PackageFolder, carried: ModuleDef[], origin: string, preserve = false): void {
    this.flush();
    this.folder = folder;
    this.filePath = folder.manifestPath;
    this.undoStacks.clear();
    this.redoStacks.clear();
    this.coalesce = null;
    this.ui = { ...this.ui, selection: [], focus: null, playing: null, sectionViews: {}, boardId: null, schematicSection: 'overview', schematicSheetId: null, schematicAssemblyId: null, schematicList: null };
    this.recoveryPending = false;
    const had = this.carried.length;
    this.carry(carried);
    if (had || this.carried.length) this.emit('catalog');
    this.writeState();
    if (preserve) {
      this.keepVersionBytes = true;
      this.project = project;
      this.rev++;
      this.packed = null;
      this.ui = { ...this.ui, ...schematicNavigation(project, this.ui) };
      this.ui.pcbView = pcbViewState(project);
      this.emit('project', origin);
    } else {
      this.commit(project, origin);
      this.flush();
    }
    this.emit('ui', this.ui, origin);
  }

  /** Starts an empty project in a new folder; its board in the units and region rebuilding the settings choose (brief 180). The previous project stays on disk. */
  newProject(name: string | undefined, origin: string, settings?: Pick<Settings, 'pcb.units' | 'pcb.regions'>): string {
    const project = createProject(name?.trim() || 'Untitled robot');
    if (settings && settings['pcb.units'] !== 'mm') project.pcb.units = settings['pcb.units'];
    if (settings?.['pcb.regions'] === 'auto') project.pcb.regionRebuild = 'auto';
    return this.adopt(project, origin);
  }

  /**
   * Opens a project that was built in memory as a new package. The previous project stays on disk.
   * `files` are the files it brings that are not in the project itself — those of its extensions — by their path in the package.
   */
  adopt(project: Project, origin: string, files: Record<string, string> = {}): string {
    const folder = new PackageFolder(newFolder(this.projectsDir, project.name));
    for (const [path, text] of Object.entries(files)) folder.putFile(path, Buffer.from(text, 'utf8'));
    this.replaceProject(project, folder, [], origin);
    return this.filePath;
  }

  /** Opens a project: its manifest (project.rsproj), its folder, an exported .robotstudio file, or a file from before packages. */
  openFile(path: string, origin: string): string {
    const opened = this.load(path);
    this.replaceProject(opened.project, opened.folder, opened.carried, origin, !opened.converted && this.hasVersionRepository(opened.folder.dir));
    return this.filePath;
  }

  /** Opens a copy of a package (a sample) as a new project of its own; the package itself is not touched. */
  openCopy(dir: string, origin: string): string {
    const from = this.load(dir);
    const now = new Date().toISOString();
    const folder = new PackageFolder(newFolder(this.projectsDir, from.project.name));
    for (const entry of from.folder.manifest().files) {
      const file = entry.holds === 'asset' ? from.folder.assetPath(entry.path) : entry.holds === 'file' ? from.folder.filePath(entry.path) : null;
      if (!file || !existsSync(file)) continue;
      // An imported model goes where models are kept; a file of an extension keeps its own path.
      if (entry.holds === 'asset') folder.putAsset(entry.path, readFileSync(file));
      else folder.putFile(entry.path, readFileSync(file));
    }
    this.replaceProject({ ...from.project, id: newId(), createdAt: now, updatedAt: now }, folder, from.carried, origin);
    return this.filePath;
  }

  // ───────────── UI state & activity ─────────────

  setUi(patch: Partial<UiState>, origin: string): UiState {
    const ids = new Set(this.project.parts.map((p) => p.id));
    const focus = patch.focus === undefined ? this.ui.focus : patch.focus;
    const navigation = schematicNavigation(this.project, this.ui, patch);
    const pcbView = pcbViewState(this.project, this.ui.pcbView, patch.pcbView, navigation.boardId ?? undefined);
    this.ui = {
      workspace: patch.workspace ?? this.ui.workspace,
      ...navigation,
      pcbView,
      selection: patch.selection ? patch.selection.filter((id) => ids.has(id)) : this.ui.selection,
      focus: focus !== null && this.project.assemblies.some((a) => a.id === focus) ? focus : null,
      playing: patch.playing === undefined ? this.ui.playing : this.project.motions.some((m) => m.id === patch.playing) ? patch.playing : null,
      theme: patch.theme === 'dark' || patch.theme === 'light' ? patch.theme : this.ui.theme,
      groups: patch.groups ? groupViews({ ...this.ui.groups, ...patch.groups }) : this.ui.groups,
      robotView: robotView({ ...DEFAULT_ROBOT_VIEW, ...this.ui.robotView }, patch.robotView),
      sectionViews: updateSectionViews(this.project, this.ui.sectionViews, patch.sectionViews),
    };
    if (patch.theme || patch.robotView) this.writeState();
    this.emit('ui', this.ui, origin);
    return this.ui;
  }

  /** Asks every open window to frame the whole robot (or the opened sub-assembly) in its 3D view. */
  requestFit(): void {
    this.emit('view', 'fit');
  }

  requestSectionLook(target: string, index: number): void {
    this.emit('section-look', target, index);
  }

  log(entry: Omit<ActivityEntry, 'id' | 'time'>): void {
    const full: ActivityEntry = { id: ++this.activitySeq, time: new Date().toISOString(), ...entry };
    this.activity.push(full);
    if (this.activity.length > ACTIVITY_LIMIT) this.activity.shift();
    this.emit('activity', full);
  }
}
