import type { Command } from './commands';
import type { Workspace } from './types';

/**
 * Undo and Redo of each place apart (brief 191): the robot's 3D design, Motion, the schematic, the PCB, the code, the Parts place,
 * the project, Build, and every editor of a sub-assembly or a part in a window of its own keep a history of their own. One project
 * still holds everything; a change is told by the place it was made in, and undone there on top of what other places did since —
 * only what that change touched goes back, and only while nobody changed the same thing after it.
 */

/** A place's history: a place of the window (`controls` is the Robot place's), or an editor of its own (`edit:assembly:<id>`, `edit:part:<id>`). */
export type HistoryScope = string;

const PLACE_NAMES: Record<string, string> = { assembly: 'Robot', motion: 'Motion', schematic: 'Schematic', pcb: 'PCB', code: 'Code', ai: 'AI', mechanical: 'Parts', project: 'Project', build: 'Build' };

/** The history a place keeps: the Robot place's for its control mode. */
export const placeScope = (workspace: Workspace): HistoryScope => workspace === 'controls' ? 'assembly' : workspace;

/** A history's name, as a person reads it. */
export function scopeName(scope: HistoryScope): string {
  if (scope.startsWith('edit:drawing:')) return `the drawing of ${scope.slice(13)}`;
  if (scope.startsWith('edit:')) return `the editor of ${scope.split(':').slice(2).join(':')}`;
  return PLACE_NAMES[scope] ?? scope;
}

/** Whether a scope is one a window may name. */
export const isHistoryScope = (scope: unknown): scope is HistoryScope => typeof scope === 'string' && (Object.hasOwn(PLACE_NAMES, scope) || /^edit:(assembly|part|design|drawing):[^:]{1,120}$/.test(scope));

/** Where a change that names no place belongs — an agent's, a service's: the place that works on what it changes. */
export function scopeOfCommand(command: Command): HistoryScope {
  const type = command.type;
  if (type.startsWith('pcb.')) return 'pcb';
  // A drawing has a history of its own, its editor's (brief 211).
  if (type.startsWith('drawing.')) return `edit:drawing:${(command as { id: string }).id}`;
  if (type.startsWith('schematic.') || type.startsWith('net.') || type.startsWith('board.') || type === 'part.swap') return 'schematic';
  if (type.startsWith('firmware.')) return 'code';
  if (type.startsWith('motion.')) return 'motion';
  if (type.startsWith('extension.')) return 'build';
  if (type.startsWith('ai.')) return 'ai';
  if (type.startsWith('project.') || type.startsWith('sensor.')) return 'project';
  return 'assembly';
}

// ───────────── what a change changed, and taking it back ─────────────

type Key = string | { id: string };
type Path = Key[];
/** One difference between the project before a change and after it. */
export type Change =
  | { kind: 'set'; path: Path; before: unknown; after: unknown }
  | { kind: 'insert'; path: Path; id: string; index: number; value: unknown }
  | { kind: 'delete'; path: Path; id: string; index: number; value: unknown }
  | { kind: 'order'; path: Path; before: string[]; after: string[] };

type Plain = Record<string, unknown>;
const isPlain = (value: unknown): value is Plain => !!value && typeof value === 'object' && !Array.isArray(value);
/** An array of things with ids of their own: told apart by id, not by place. */
const idsOf = (list: unknown[]): string[] | null => {
  if (!list.length || !list.every((item) => isPlain(item) && typeof item.id === 'string')) return null;
  const ids = list.map((item) => (item as Plain).id as string);
  return new Set(ids).size === ids.length ? ids : null;
};

export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  if (isPlain(a) && isPlain(b)) {
    const keys = Object.keys(a).filter((key) => a[key] !== undefined), others = Object.keys(b).filter((key) => b[key] !== undefined);
    return keys.length === others.length && keys.every((key) => sameValue(a[key], b[key]));
  }
  return false;
}

/** What differs between two projects, as small changes: a part's field, a track added, an order changed. Shared parts are skipped at once. */
export function changesBetween(before: unknown, after: unknown, path: Path = []): Change[] {
  if (Object.is(before, after)) return [];
  if (isPlain(before) && isPlain(after)) {
    // When the project was last changed is no place's edit: every change stamps it, none takes it back.
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => path.length || key !== 'updatedAt');
    return keys.flatMap((key) => changesBetween(before[key], after[key], [...path, key]));
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    const was = idsOf(before), is = idsOf(after);
    if (was && is || was && !after.length || is && !before.length) {
      const wasIds = was ?? [], isIds = is ?? [], out: Change[] = [];
      const byId = (list: unknown[]) => new Map(list.map((item) => [(item as Plain).id as string, item]));
      const old = byId(before), now = byId(after);
      wasIds.forEach((id, index) => { if (!now.has(id)) out.push({ kind: 'delete', path, id, index, value: old.get(id) }); });
      isIds.forEach((id, index) => { if (!old.has(id)) out.push({ kind: 'insert', path, id, index, value: now.get(id) }); else out.push(...changesBetween(old.get(id), now.get(id), [...path, { id }])); });
      const kept = wasIds.filter((id) => now.has(id)), stays = isIds.filter((id) => old.has(id));
      if (kept.some((id, i) => id !== stays[i])) out.push({ kind: 'order', path, before: kept, after: stays });
      return out;
    }
  }
  return sameValue(before, after) ? [] : [{ kind: 'set', path, before, after }];
}

/** The container at a path, followed through objects and through id arrays; undefined when it is not there. */
function at(root: unknown, path: Path): unknown {
  let here = root;
  for (const key of path) {
    if (typeof key === 'string') here = isPlain(here) ? here[key] : undefined;
    else here = Array.isArray(here) ? here.find((item) => isPlain(item) && item.id === key.id) : undefined;
    if (here === undefined) return undefined;
  }
  return here;
}

/** Thrown when what a change touched was changed again since: the change cannot be taken back alone. */
export class HistoryConflict extends Error {}

/**
 * The changes taken back (`back`) or made again (`!back`) on `current`, a copy of which is returned; refused whole, as a
 * HistoryConflict, when something they touched no longer is as they left it.
 */
export function applyChanges<T>(current: T, changes: Change[], back: boolean): T {
  const root = structuredClone(current) as unknown;
  const list = back ? [...changes].reverse() : changes;
  const conflict = () => { throw new HistoryConflict('What this change touched was changed again since.'); };
  for (const change of list) {
    const parentPath = change.path.slice(0, -1), last = change.path[change.path.length - 1];
    if (change.kind === 'set') {
      const from = back ? change.after : change.before, to = back ? change.before : change.after;
      const parent = change.path.length ? at(root, parentPath) : undefined;
      if (!change.path.length) conflict();
      if (typeof last === 'string') {
        if (!isPlain(parent) || !sameValue(parent[last], from)) conflict();
        const host = parent as Plain;
        if (to === undefined) delete host[last]; else host[last] = structuredClone(to);
      } else {
        if (!Array.isArray(parent)) conflict();
        const list = parent as unknown[], index = list.findIndex((item) => isPlain(item) && item.id === last.id);
        if (index < 0 || !sameValue(list[index], from)) conflict();
        list[index] = structuredClone(to);
      }
      continue;
    }
    const list = at(root, change.path);
    if (change.kind === 'order') {
      if (!Array.isArray(list)) continue;
      const from = back ? change.after : change.before, to = back ? change.before : change.after;
      const ids = list.map((item) => (item as Plain).id).filter((id) => from.includes(id as string));
      // An order changed since is left as it is: it is no edit of anything.
      if (ids.length !== from.length || ids.some((id, i) => id !== from[i])) continue;
      const moved = to.map((id) => list.find((item) => (item as Plain).id === id));
      let next = 0;
      for (let i = 0; i < list.length; i++) if (from.includes((list[i] as Plain).id as string)) list[i] = moved[next++];
      continue;
    }
    const adding = change.kind === 'insert' ? !back : back;
    if (!Array.isArray(list)) conflict();
    const items = list as unknown[], index = items.findIndex((item) => isPlain(item) && item.id === change.id);
    if (adding) {
      if (index >= 0) conflict();
      items.splice(Math.min(change.index, items.length), 0, structuredClone(change.value));
    } else {
      if (index < 0 || !sameValue(items[index], change.value)) conflict();
      items.splice(index, 1);
    }
  }
  return root as T;
}
