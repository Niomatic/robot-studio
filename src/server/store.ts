import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILTIN_CATALOG } from '@core/catalog';
import { applyCommand, type Command } from '@core/commands';
import { groupViews } from '@core/groups';
import { createProject, makeLookup, normalizeModule, normalizeProject } from '@core/project';
import type { LibraryError, ProjectState } from '@core/protocol';
import type { ActivityEntry, ModuleDef, ModuleLookup, Project, UiState } from '@core/types';

const HISTORY_LIMIT = 200;
const ACTIVITY_LIMIT = 300;
const SAVE_DELAY_MS = 350;
/** Consecutive edits of the same firmware file within this window share one undo step. */
const COALESCE_MS = 4000;

/**
 * The single owner of the live project. Everything — the UI over WebSocket and agents
 * over MCP — reads and mutates the project through this object.
 *
 * Events: "project" (origin), "catalog", "activity" (entry), "ui" (state, origin).
 */
export class ProjectStore extends EventEmitter {
  project: Project;
  rev = 0;
  filePath: string;
  library: ModuleDef[] = [];
  libraryErrors: LibraryError[] = [];
  ui: UiState = { workspace: 'assembly', selection: [], focus: null, playing: null, theme: 'dark', groups: {} };
  activity: ActivityEntry[] = [];

  /** True when nothing had ever been saved in this data folder: a first run. */
  readonly fresh: boolean;
  readonly projectsDir: string;
  readonly libraryDir: string;

  private undoStack: Project[] = [];
  private redoStack: Project[] = [];
  private coalesce: { key: string; at: number } | null = null;
  private saveTimer: NodeJS.Timeout | null = null;
  private dirty = false;
  private libraryMap = new Map<string, ModuleDef>();
  private activitySeq = 0;
  private libraryTimer: NodeJS.Timeout | null = null;

  constructor(readonly dataDir: string) {
    super();
    this.projectsDir = join(dataDir, 'projects');
    this.libraryDir = join(dataDir, 'library');
    mkdirSync(this.projectsDir, { recursive: true });
    mkdirSync(this.libraryDir, { recursive: true });
    this.loadLibrary();
    this.watchLibrary();

    const state = this.readState();
    const remembered = state.lastFile;
    if (state.theme === 'light') this.ui = { ...this.ui, theme: 'light' };
    this.filePath = remembered && existsSync(remembered) ? remembered : join(this.projectsDir, 'autosave.rsproj');
    const saved = this.readProject(this.filePath);
    this.fresh = !saved && !remembered;
    this.project = saved ?? createProject();
  }

  // ───────────── catalog ─────────────

  get catalog(): ModuleDef[] {
    return [...BUILTIN_CATALOG, ...this.library];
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
    this.libraryMap = new Map([...BUILTIN_CATALOG, ...modules].map((m) => [m.id, m]));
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

  // ───────────── state ─────────────

  get state(): ProjectState {
    return { project: this.project, rev: this.rev, canUndo: this.undoStack.length > 0, canRedo: this.redoStack.length > 0, filePath: this.filePath };
  }

  dispatch(cmd: Command, origin: string): Record<string, unknown> {
    const { project, result } = applyCommand(this.project, cmd, this.libraryLookup);
    // Typing in one file, or nudging the same joints, is one undo step.
    const key = cmd.type === 'firmware.write' ? `${origin}:${cmd.partId}:${cmd.path}` : cmd.type === 'joint.move' ? `${origin}:joints:${Object.keys(cmd.values).sort().join(',')}` : null;
    const now = Date.now();
    const merge = key !== null && this.coalesce?.key === key && now - this.coalesce.at < COALESCE_MS;
    if (!merge) {
      this.undoStack.push(this.project);
      if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    }
    this.coalesce = key ? { key, at: now } : null;
    this.redoStack = [];
    this.commit(project, origin);
    return result;
  }

  undo(origin: string): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(this.project);
    this.coalesce = null;
    this.commit(prev, origin);
    return true;
  }

  redo(origin: string): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(this.project);
    this.coalesce = null;
    this.commit(next, origin);
    return true;
  }

  private commit(project: Project, origin: string): void {
    this.project = project;
    this.rev++;
    // Selection and focus may point at things that no longer exist.
    const ids = new Set(project.parts.map((p) => p.id));
    if (this.ui.selection.some((id) => !ids.has(id))) this.ui = { ...this.ui, selection: this.ui.selection.filter((id) => ids.has(id)) };
    if (this.ui.focus && !project.assemblies.some((a) => a.id === this.ui.focus)) this.ui = { ...this.ui, focus: null };
    this.scheduleSave();
    this.emit('project', origin);
  }

  // ───────────── files ─────────────

  private readProject(path: string): Project | null {
    try {
      if (!existsSync(path)) return null;
      return normalizeProject(JSON.parse(readFileSync(path, 'utf8')));
    } catch (e) {
      console.error(`[robot-studio] could not read ${path}:`, (e as Error).message);
      return null;
    }
  }

  private readState(): { lastFile?: string; theme?: string } {
    try {
      return JSON.parse(readFileSync(join(this.dataDir, 'state.json'), 'utf8'));
    } catch {
      return {};
    }
  }

  private writeState(): void {
    try {
      writeFileSync(join(this.dataDir, 'state.json'), JSON.stringify({ lastFile: this.filePath, theme: this.ui.theme }, null, 2), 'utf8');
    } catch {
      /* non-fatal */
    }
  }

  private scheduleSave(): void {
    this.dirty = true;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), SAVE_DELAY_MS);
  }

  /** Writes the project to disk now (atomic: temp file + rename). */
  flush(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.dirty) return;
    try {
      const tmp = `${this.filePath}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.project, null, 2), 'utf8');
      renameSync(tmp, this.filePath);
      this.dirty = false;
    } catch (e) {
      console.error('[robot-studio] autosave failed:', (e as Error).message);
    }
  }

  private replaceProject(project: Project, filePath: string, origin: string): void {
    this.flush();
    this.filePath = filePath;
    this.undoStack = [];
    this.redoStack = [];
    this.coalesce = null;
    this.ui = { ...this.ui, selection: [], playing: null };
    this.writeState();
    this.commit(project, origin);
    this.flush();
    this.emit('ui', this.ui, origin);
  }

  /** Starts an empty project in a new file. The previous project stays on disk. */
  newProject(name: string | undefined, origin: string): string {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    const slug = (name ?? 'robot').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';
    const path = join(this.projectsDir, `${slug}-${stamp}.rsproj`);
    this.replaceProject(createProject(name?.trim() || 'Untitled robot'), path, origin);
    return path;
  }

  /** Opens a project that was built in memory (a sample) as a new file. The previous project stays on disk. */
  adopt(project: Project, origin: string): string {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';
    const path = join(this.projectsDir, `${slug}-${stamp}.rsproj`);
    this.replaceProject(project, path, origin);
    return path;
  }

  openFile(path: string, origin: string): void {
    const project = normalizeProject(JSON.parse(readFileSync(path, 'utf8')));
    this.replaceProject(project, path, origin);
  }

  saveAs(path: string, origin: string): void {
    this.flush();
    this.filePath = path;
    this.dirty = true;
    this.flush();
    this.writeState();
    this.emit('project', origin);
  }

  // ───────────── UI state & activity ─────────────

  setUi(patch: Partial<UiState>, origin: string): UiState {
    const ids = new Set(this.project.parts.map((p) => p.id));
    const focus = patch.focus === undefined ? this.ui.focus : patch.focus;
    this.ui = {
      workspace: patch.workspace ?? this.ui.workspace,
      selection: patch.selection ? patch.selection.filter((id) => ids.has(id)) : this.ui.selection,
      focus: focus !== null && this.project.assemblies.some((a) => a.id === focus) ? focus : null,
      playing: patch.playing === undefined ? this.ui.playing : this.project.motions.some((m) => m.id === patch.playing) ? patch.playing : null,
      theme: patch.theme === 'dark' || patch.theme === 'light' ? patch.theme : this.ui.theme,
      groups: patch.groups ? groupViews({ ...this.ui.groups, ...patch.groups }) : this.ui.groups,
    };
    if (patch.theme) this.writeState();
    this.emit('ui', this.ui, origin);
    return this.ui;
  }

  /** Asks every open window to frame the whole robot (or the opened sub-assembly) in its 3D view. */
  requestFit(): void {
    this.emit('view', 'fit');
  }

  log(entry: Omit<ActivityEntry, 'id' | 'time'>): void {
    const full: ActivityEntry = { id: ++this.activitySeq, time: new Date().toISOString(), ...entry };
    this.activity.push(full);
    if (this.activity.length > ACTIVITY_LIMIT) this.activity.shift();
    this.emit('activity', full);
  }
}
