import { existsSync, readFileSync, renameSync, statSync, writeFileSync, type Stats } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { MANIFEST_NAME, OLD_MANIFEST_NAME, isManifest } from '@core/package';
import { makeLookup, normalizeModule, normalizeProject } from '@core/project';
import { summarizeProject, type ProjectSummary } from '@core/projectSummary';
import type { RecentProject } from '@core/protocol';
import type { ModuleDef, Project } from '@core/types';
import { PackageFolder } from '../package/PackageFolder';
import { projectFile } from '../package/locate';
import type { ProjectStore } from '../store';
import { pathKey } from './pathKey';
import { Thumbnails } from './Thumbnails';

const LIMIT = 16;

interface Entry {
  path: string;
  openedAt: string;
}

const statOf = (path: string): Stats | null => {
  try {
    return statSync(path);
  } catch {
    return null;
  }
};

/** What a project's file holds, read without opening it: a package by its manifest, or a single file from before packages. */
function readProject(path: string, library: (id: string) => ModuleDef | undefined): { project: Project; lookup: (id: string) => ModuleDef | undefined } {
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isManifest(raw)) {
    const project = normalizeProject(raw);
    return { project, lookup: makeLookup(project, library) };
  }
  const read = new PackageFolder(dirname(path)).read();
  const project = normalizeProject(read.project);
  // The package carries copies of the standard parts it uses: they count, as they do when it is open.
  const carried = new Map<string, ModuleDef>();
  for (const raw of read.library) {
    try {
      const m = normalizeModule(raw, 'library');
      carried.set(m.id, m);
    } catch {
      /* a part it carries that cannot be read: its group is counted by the app's own copy, if there is one */
    }
  }
  return { project, lookup: makeLookup(project, (id) => library(id) ?? carried.get(id)) };
}

/**
 * The projects opened lately, newest first (brief 102). A project is recorded when the store
 * moves to it — opened, made new, or a sample — by the path of its manifest, and the list
 * lives in recent.json in the data folder. Forgetting one never touches its files.
 */
export class RecentProjects {
  readonly thumbnails: Thumbnails;
  private entries: Entry[];
  private last = '';
  private readonly file: string;
  /** What each file holds, read once per version of the file. */
  private summaries = new Map<string, { stamp: string; summary: ProjectSummary | null }>();

  constructor(private store: ProjectStore, dataDir: string) {
    this.file = join(dataDir, 'recent.json');
    this.thumbnails = new Thumbnails(join(dataDir, 'thumbs'));
    this.entries = this.read();
    // The project the studio starts on counts once it exists on disk; a first run's empty autosave does not, until it is edited.
    if (existsSync(store.filePath)) this.note();
    store.on('project', () => this.note());
  }

  list(): RecentProject[] {
    const current = pathKey(this.store.filePath);
    return this.entries.map(({ path, openedAt }) => {
      const isCurrent = pathKey(path) === current;
      // A package not opened since its manifest was renamed still has it under the old name.
      const file = projectFile(path);
      const stat = statOf(file);
      const summary = isCurrent ? summarizeProject(this.store.project, this.store.lookup) : stat ? this.summaryOf(file, stat) : null;
      return {
        path,
        openedAt,
        modifiedAt: stat ? stat.mtime.toISOString() : null,
        current: isCurrent,
        state: summary ? 'ok' : stat ? 'unreadable' : 'missing',
        summary,
        thumbnail: this.thumbnails.read(path),
      };
    });
  }

  /** Opens a project of the list; the one open already stays as it is. */
  open(path: string, origin: string): { file: string; name: string } {
    const entry = this.entries.find((e) => pathKey(e.path) === pathKey(path));
    if (!entry) throw new Error('That project is not in the list of recent projects.');
    if (pathKey(entry.path) !== pathKey(this.store.filePath)) {
      const file = projectFile(entry.path);
      if (!existsSync(file)) throw new Error(`The file is no longer there: ${entry.path}`);
      this.store.openFile(file, origin);
    }
    return { file: this.store.filePath, name: this.store.project.name };
  }

  /** Takes a project off the list (and its picture). The project file itself stays where it is. */
  forget(path: string): { forgotten: boolean } {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => pathKey(e.path) !== pathKey(path));
    this.thumbnails.remove(path);
    this.write();
    return { forgotten: this.entries.length < before };
  }

  /** A picture of the open project, taken by the window as the person leaves it for Home. */
  saveThumbnail(dataUrl: string): void {
    this.thumbnails.save(this.store.filePath, dataUrl);
  }

  private note(): void {
    const path = this.store.filePath;
    if (path === this.last) return;
    // The project being left was edited while it was open: what was read of it before no longer holds.
    this.summaries.delete(pathKey(this.last));
    this.last = path;
    this.entries = [{ path, openedAt: new Date().toISOString() }, ...this.entries.filter((e) => pathKey(e.path) !== pathKey(path))].slice(0, LIMIT);
    this.write();
  }

  private summaryOf(path: string, stat: Stats): ProjectSummary | null {
    const stamp = `${stat.mtimeMs}:${stat.size}`;
    const known = this.summaries.get(pathKey(path));
    if (known?.stamp === stamp) return known.summary;
    let summary: ProjectSummary | null = null;
    try {
      const { project, lookup } = readProject(path, this.store.libraryLookup);
      summary = summarizeProject(project, lookup);
    } catch {
      /* not a project the studio can read: listed as such */
    }
    this.summaries.set(pathKey(path), { stamp, summary });
    return summary;
  }

  private read(): Entry[] {
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8'));
      const list: unknown[] = Array.isArray(raw?.projects) ? raw.projects : [];
      const entries = list.filter((e): e is Entry => typeof (e as Entry)?.path === 'string' && typeof (e as Entry)?.openedAt === 'string');
      // A package is remembered by its manifest's own name (format 2026-11-18); its picture moves with it.
      const seen = new Set<string>();
      return entries
        .map((e) => {
          if (basename(e.path) !== OLD_MANIFEST_NAME) return e;
          const path = join(dirname(e.path), MANIFEST_NAME);
          this.thumbnails.move(e.path, path);
          return { ...e, path };
        })
        .filter((e) => {
          const key = pathKey(e.path);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .slice(0, LIMIT);
    } catch {
      return [];
    }
  }

  private write(): void {
    try {
      writeFileSync(`${this.file}.tmp`, JSON.stringify({ projects: this.entries }, null, 2), 'utf8');
      renameSync(`${this.file}.tmp`, this.file);
    } catch (e) {
      console.error('[robot-studio] could not save the list of recent projects:', (e as Error).message);
    }
  }
}
