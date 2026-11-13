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

export function symbolLayout(def: ModuleDef): SymbolLayout {
  const hit = cache.get(def);
  if (hit) return hit;

  const left: PinDef[] = [];
  const right: PinDef[] = [];
  for (const p of def.pins ?? []) {
    if (p.side === 'left') left.push(p);
    else if (p.side === 'right') right.push(p);
    else (left.length <= right.length ? left : right).push(p);
  }
  // A one-sided symbol reads badly when it is very tall: balance it.
  if (!right.length && left.length > 6) right.push(...left.splice(Math.ceil(left.length / 2)));

  const longest = (list: PinDef[]) => list.reduce((m, p) => Math.max(m, p.name.length), 0);
  const raw = Math.max(SCH.minWidth, (longest(left) + longest(right)) * SCH.charWidth + 44);
  const width = Math.ceil(raw / SCH.grid) * SCH.grid;
  const rows = Math.max(left.length, right.length, 1);
  const height = Math.ceil((SCH.header + rows * SCH.pitch + SCH.bottom) / SCH.grid) * SCH.grid;

  const pins: SymbolPin[] = [];
  left.forEach((pin, i) => pins.push({ pin, side: 'left', x: -SCH.stub, y: SCH.header + i * SCH.pitch + SCH.pitch / 2 }));
  right.forEach((pin, i) => pins.push({ pin, side: 'right', x: width + SCH.stub, y: SCH.header + i * SCH.pitch + SCH.pitch / 2 }));

  const layout: SymbolLayout = { width, height, pins, byId: Object.fromEntries(pins.map((p) => [p.pin.id, p])) };
  cache.set(def, layout);
  return layout;
}

/**
 * Sheet columns, left to right, so a new schematic reads the way signals flow:
 * supplies → controllers → drivers / sensors / peripherals → motors and other loads.
 */
const COLUMN_X = [80, 420, 800, 1140];
const COLUMN_OF: Partial<Record<Category, number>> = { power: 0, controller: 1, driver: 2, sensor: 2, comms: 2, display: 2, motor: 3 };

/** First free position on the sheet for a new symbol of this module, in the column that suits its category. */
export function nextSchematicSlot(project: Project, lookup: ModuleLookup, def: ModuleDef): { x: number; y: number } {
  const me = symbolLayout(def);
  const gap = 40;
  const occupied = project.parts
    .filter((p) => p.schematic)
    .map((p) => {
      const d = lookup(p.moduleId);
      const l = d ? symbolLayout(d) : { width: SCH.minWidth, height: 100 };
      return { x0: p.schematic!.x - SCH.stub - gap, y0: p.schematic!.y - gap, x1: p.schematic!.x + l.width + SCH.stub + gap, y1: p.schematic!.y + l.height + gap };
    });
  const x = COLUMN_X[COLUMN_OF[def.category] ?? 3];
  for (let y = 40; y < 20000; y += SCH.grid) {
    const r = { x0: x - SCH.stub, y0: y, x1: x + me.width + SCH.stub, y1: y + me.height };
    if (!occupied.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0)) return { x, y };
  }
  return { x, y: 40 };
}
