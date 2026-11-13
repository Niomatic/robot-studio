import type { Category, ModuleDef, ModuleLookup, PinDef, Project } from './types';

/** Schematic sheet metrics (sheet units ≈ px at 100 % zoom). */
export const SCH = { pitch: 20, stub: 20, header: 30, bottom: 12, charWidth: 6.4, minWidth: 120, grid: 20 };

export interface SymbolPin {
  pin: PinDef;
  /** Wire attachment point, relative to the symbol's top-left corner. */
  x: number;
  y: number;
  side: 'left' | 'right';
}

export interface SymbolLayout {
  width: number;
  height: number;
  pins: SymbolPin[];
  byId: Record<string, SymbolPin>;
}

const cache = new WeakMap<ModuleDef, SymbolLayout>();

function layoutOf(def: ModuleDef, pinsShown: PinDef[]): SymbolLayout {
  const left: PinDef[] = [];
  const right: PinDef[] = [];
  for (const p of pinsShown) {
    if (p.side === 'left') left.push(p);
    else if (p.side === 'right') right.push(p);
    else (left.length <= right.length ? left : right).push(p);
  }
  // A one-sided symbol reads badly when it is very tall: balance it.
  if (!right.length && left.length > 6) right.push(...left.splice(Math.ceil(left.length / 2)));

  // The width is that of the whole module, so a symbol does not change width with the pins shown.
  const all = def.pins ?? [];
  const longest = (side: 'left' | 'right') => all.filter((p) => (p.side ?? side) === side).reduce((m, p) => Math.max(m, p.name.length), 0);
  const raw = Math.max(SCH.minWidth, (longest('left') + longest('right')) * SCH.charWidth + 44);
  const width = Math.ceil(raw / SCH.grid) * SCH.grid;
  const rows = Math.max(left.length, right.length, 1);
  const height = Math.ceil((SCH.header + rows * SCH.pitch + SCH.bottom) / SCH.grid) * SCH.grid;

  const pins: SymbolPin[] = [];
  left.forEach((pin, i) => pins.push({ pin, side: 'left', x: -SCH.stub, y: SCH.header + i * SCH.pitch + SCH.pitch / 2 }));
  right.forEach((pin, i) => pins.push({ pin, side: 'right', x: width + SCH.stub, y: SCH.header + i * SCH.pitch + SCH.pitch / 2 }));
  return { width, height, pins, byId: Object.fromEntries(pins.map((p) => [p.pin.id, p])) };
}

/**
 * The symbol of a module: a box with its pins left and right. With `only`, just those
 * pins are drawn (the sheet's "connected pins" view); the box keeps its width.
 */
export function symbolLayout(def: ModuleDef, only?: Set<string>): SymbolLayout {
  if (only) return layoutOf(def, (def.pins ?? []).filter((p) => only.has(p.id)));
  let layout = cache.get(def);
  if (!layout) {
    layout = layoutOf(def, def.pins ?? []);
    cache.set(def, layout);
  }
  return layout;
}

/**
 * Sheet columns, left to right, so a new schematic reads the way signals flow:
 * supplies → controllers → drivers / sensors / peripherals → motors and other loads.
 */
const COLUMN_X = [80, 420, 800, 1140];
const COLUMN_OF: Partial<Record<Category, number>> = { power: 0, controller: 1, driver: 2, sensor: 2, comms: 2, display: 2, motor: 3 };
/** The last column wraps into further columns at this height, so eighteen servos are a block, not a ribbon. */
const WRAP_Y = 700;
const WRAP_DX = 260;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function freeSlot(occupied: Box[], def: ModuleDef): { x: number; y: number } {
  const me = symbolLayout(def);
  const column = COLUMN_OF[def.category] ?? 3;
  const wraps = column === COLUMN_X.length - 1;
  for (let lane = 0; lane < (wraps ? 12 : 1); lane++) {
    const x = COLUMN_X[column] + lane * WRAP_DX;
    for (let y = 40; y < (wraps ? WRAP_Y : 20000); y += SCH.grid) {
      const r = { x0: x - SCH.stub, y0: y, x1: x + me.width + SCH.stub, y1: y + me.height };
      if (!occupied.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0)) return { x, y };
    }
  }
  return { x: COLUMN_X[column], y: 40 };
}

const GAP = 40;
const boxAt = (at: { x: number; y: number }, layout: { width: number; height: number }): Box => ({ x0: at.x - SCH.stub - GAP, y0: at.y - GAP, x1: at.x + layout.width + SCH.stub + GAP, y1: at.y + layout.height + GAP });

/** First free position on the sheet for a new symbol of this module, in the column that suits its category. */
export function nextSchematicSlot(project: Project, lookup: ModuleLookup, def: ModuleDef): { x: number; y: number } {
  const occupied = project.parts
    .filter((p) => p.schematic)
    .map((p) => {
      const d = lookup(p.moduleId);
      return boxAt(p.schematic!, d ? symbolLayout(d) : { width: SCH.minWidth, height: 100 });
    });
  return freeSlot(occupied, def);
}

/** A fresh place for every symbol, in the columns a new sheet would have: what "Tidy up" stores. */
export function arrangeSchematic(project: Project, lookup: ModuleLookup): Record<string, { x: number; y: number }> {
  const occupied: Box[] = [];
  const places: Record<string, { x: number; y: number }> = {};
  for (const part of project.parts) {
    const def = lookup(part.moduleId);
    if (!def?.pins?.length) continue;
    const at = freeSlot(occupied, def);
    occupied.push(boxAt(at, symbolLayout(def)));
    places[part.id] = at;
  }
  return places;
}
