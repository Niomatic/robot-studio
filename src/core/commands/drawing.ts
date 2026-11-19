import { nextItemId, normalizeItem, normalizeSetup, type DrawingItem, type DrawingSetup } from '../drawing/setup';
import type { ModuleDef, ModuleLookup, Project, Vec2 } from '../types';

/**
 * Commands on a made part's drawing (brief 211): what a person or an agent lays over the drawing the solid gives. Each
 * is one step of the drawing's own history; none touches the part's shape or how it is made.
 */
export type DrawingCommand =
  /** The sheet: paper, scale, views left out or moved, holes dimensioned or tabled, who drew it. A field left out stays; null clears it; `at` and `title` are merged, a view's null puts it back where the layout puts it. */
  | { type: 'drawing.sheet'; id: string; paper?: string | null; scale?: number | null; hide?: string[] | null; at?: Record<string, Vec2 | null> | null; holes?: string | null; title?: Record<string, string | null> | null }
  /** An item added (no id, or a new one) or replaced whole (the id of one it has). */
  | { type: 'drawing.item'; id: string; item: unknown }
  | { type: 'drawing.remove'; id: string; items: string[] }
  /** One of the drawing's own dimensions hidden or shown again, or moved (paper mm; null puts it back). */
  | { type: 'drawing.annotation'; id: string; key: string; hidden?: boolean; moved?: Vec2 | null };

type Result = Record<string, unknown>;

/** The made part whose drawing a command changes: one of this project's, made, with a solid, and no circuit board. */
function made(p: Project, id: string, library: ModuleLookup): ModuleDef & { manufacturing: NonNullable<ModuleDef['manufacturing']> } {
  const def = p.customModules.find((m) => m.id === id);
  if (!def) throw new Error(library(id) ? `"${id}" is a catalog part: it is bought, not made here, and has no drawing.` : `"${id}" is not a custom module of this project.`);
  if (!def.manufacturing) throw new Error(`${def.name} is bought, not made: only a made part has a manufacturing drawing.`);
  if (def.board || def.manufacturing.process === 'pcb') throw new Error(`${def.name} is a circuit board: it is made from its PCB's fabrication files, not from a drawing.`);
  if (!def.solid) throw new Error(`${def.name} is drawn from simple shapes, not as a solid: it has no drawing.`);
  return def as ModuleDef & { manufacturing: NonNullable<ModuleDef['manufacturing']> };
}

/** The setup checked whole and kept, or taken away when it says nothing. */
function keep(def: ModuleDef & { manufacturing: NonNullable<ModuleDef['manufacturing']> }, next: DrawingSetup): DrawingSetup | undefined {
  const setup = normalizeSetup(next);
  if (setup) def.manufacturing.drawing = setup;
  else delete def.manufacturing.drawing;
  return setup;
}

function sheet(p: Project, cmd: Extract<DrawingCommand, { type: 'drawing.sheet' }>, library: ModuleLookup): Result {
  const def = made(p, cmd.id, library);
  const next: Record<string, unknown> = { ...def.manufacturing.drawing };
  for (const k of ['paper', 'scale', 'hide', 'holes'] as const) {
    if (cmd[k] === null) delete next[k];
    else if (cmd[k] !== undefined) next[k] = cmd[k];
  }
  if (cmd.at === null) delete next.at;
  else if (cmd.at) next.at = Object.fromEntries(Object.entries({ ...(next.at as object), ...cmd.at }).filter(([, v]) => v !== null));
  if (cmd.title === null) delete next.title;
  else if (cmd.title) next.title = Object.fromEntries(Object.entries({ ...(next.title as object), ...cmd.title }).filter(([, v]) => v !== null && v !== ''));
  return { id: def.id, drawing: keep(def, next as DrawingSetup) ?? null };
}

function item(p: Project, cmd: Extract<DrawingCommand, { type: 'drawing.item' }>, library: ModuleLookup): Result {
  const def = made(p, cmd.id, library);
  const setup = def.manufacturing.drawing ?? {};
  const items = setup.items ?? [];
  const raw = cmd.item && typeof cmd.item === 'object' ? (cmd.item as Record<string, unknown>) : {};
  const id = typeof raw.id === 'string' && raw.id ? raw.id : nextItemId(items, raw.kind as DrawingItem['kind']);
  const one = normalizeItem({ ...raw, id });
  const at = items.findIndex((i) => i.id === id);
  keep(def, { ...setup, items: at >= 0 ? items.map((i, k) => (k === at ? one : i)) : [...items, one] });
  return { id: def.id, item: one, replaced: at >= 0 };
}

function remove(p: Project, cmd: Extract<DrawingCommand, { type: 'drawing.remove' }>, library: ModuleLookup): Result {
  const def = made(p, cmd.id, library);
  const setup = def.manufacturing.drawing ?? {};
  const gone = new Set(cmd.items);
  const missing = cmd.items.filter((id) => !(setup.items ?? []).some((i) => i.id === id));
  if (missing.length) throw new Error(`The drawing of ${def.name} has no item ${missing.join(', ')}.`);
  keep(def, { ...setup, items: (setup.items ?? []).filter((i) => !gone.has(i.id)) });
  return { id: def.id, removed: cmd.items };
}

function annotation(p: Project, cmd: Extract<DrawingCommand, { type: 'drawing.annotation' }>, library: ModuleLookup): Result {
  const def = made(p, cmd.id, library);
  const setup = def.manufacturing.drawing ?? {};
  if (typeof cmd.key !== 'string' || !cmd.key) throw new Error('key must name one of the drawing\'s own dimensions (get_drawing lists them).');
  const hidden = new Set(setup.hidden ?? []);
  if (cmd.hidden === true) hidden.add(cmd.key);
  else if (cmd.hidden === false) hidden.delete(cmd.key);
  const moved = { ...setup.moved };
  if (cmd.moved === null) delete moved[cmd.key];
  else if (cmd.moved) moved[cmd.key] = cmd.moved;
  keep(def, { ...setup, hidden: [...hidden], moved });
  return { id: def.id, key: cmd.key, hidden: hidden.has(cmd.key), moved: moved[cmd.key] ?? null };
}

export function applyDrawingCommand(p: Project, cmd: DrawingCommand, library: ModuleLookup): Result {
  switch (cmd.type) {
    case 'drawing.sheet':
      return sheet(p, cmd, library);
    case 'drawing.item':
      return item(p, cmd, library);
    case 'drawing.remove':
      return remove(p, cmd, library);
    case 'drawing.annotation':
      return annotation(p, cmd, library);
  }
}
