import type { Category, ModuleDef, ModuleLookup, PinDef, Project } from './types';
import { symbolGraphic, type SymbolPrimitive, type SymbolSide } from './symbols';
import { deviceSymbol } from './deviceSymbols';
import type { SymbolGraphicData } from './symbols';

/** Schematic sheet metrics (sheet units ≈ px at 100 % zoom). */
export const SCH = { pitch: 20, stub: 20, header: 30, bottom: 12, charWidth: 8.4, minWidth: 160, grid: 20 };

export interface SymbolPin {
  pin: PinDef;
  /** Wire attachment point, relative to the symbol's top-left corner. */
  x: number;
  y: number;
  side: SymbolSide;
}

export interface SymbolBounds { x0: number; y0: number; x1: number; y1: number }
export interface SymbolLayout {
  device?: 'actuator' | 'battery';
  deviceCaption?: string;
  source?: SymbolGraphicData['source'];
  width: number;
  height: number;
  pins: SymbolPin[];
  byId: Record<string, SymbolPin>;
  /** Shared native drawing, in the same local coordinates as the pin anchors. */
  primitives: readonly SymbolPrimitive[];
  body: SymbolBounds;
  /** Leads and reserved reference/value/name space, used by Tidy without moving saved layouts. */
  bounds: SymbolBounds;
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
  const primitives: SymbolPrimitive[] = [
    { type: 'rect', x: 0, y: 0, width, height, strokeWidth: 1.6, fill: 'background' },
    ...pins.map(({ x, y, side }): SymbolPrimitive => ({ type: 'line', x1: side === 'left' ? 0 : width, y1: y, x2: x, y2: y, strokeWidth: 1.6 })),
  ];
  return { width, height, pins, byId: Object.fromEntries(pins.map((p) => [p.pin.id, p])), primitives,
    body: { x0: 0, y0: 0, x1: width, y1: height },
    bounds: { x0: -SCH.stub - 12, y0: -32, x1: width + SCH.stub + 12, y1: height + 110 },
  };
}

/**
 * The symbol of a module: a box with its pins left and right. With `only`, just those
 * pins are drawn (the sheet's "connected pins" view); full bounds and all anchor positions stay fixed.
 */
export function symbolLayout(def: ModuleDef, only?: Set<string>): SymbolLayout {
  const device = !def.schematicSymbol && deviceSymbol(def);
  if (device) {
    const pins = device.pins.map(({ pinId, ...at }) => ({ ...at, pin: def.pins!.find((pin) => pin.id === pinId)! }));
    const labelRight = Math.max(device.width + 40, ...pins.map(({ pin, side }) => (side === 'top' || side === 'bottom') && pin.name !== pin.id ? 80 + pin.name.length * SCH.charWidth : 0));
    return { width: device.width, height: device.height, pins, byId: Object.fromEntries(pins.map((pin) => [pin.pin.id, pin])), primitives: device.primitives,
      body: device.body, bounds: { x0: -40, y0: -32, x1: labelRight, y1: device.height + 110 }, device: device.device, deviceCaption: device.caption, source: device.source };
  }
  if (def.schematicSymbol) {
    const graphic = symbolGraphic(def.schematicSymbol.kind);
    const pins = graphic.pins.map(({ pinId, ...at }) => ({ ...at, pin: def.pins!.find((pin) => pin.id === pinId)! }));
    const connector = def.schematicSymbol.kind.startsWith('connector');
    const body = connector ? { x0: 30, y0: 30, x1: 50, y1: graphic.height - 30 }
      : def.schematicSymbol.kind === 'resistor' ? { x0: 32, y0: 10, x1: 48, y1: 50 } : { x0: 22, y0: 22, x1: 58, y1: 38 };
    const bounds = { x0: connector ? -24 : -8, y0: connector ? -24 : -16, x1: graphic.width + (connector ? 40 : 110), y1: graphic.height + (connector ? 60 : 30) };
    return { width: graphic.width, height: graphic.height, pins, byId: Object.fromEntries(pins.map((pin) => [pin.pin.id, pin])), primitives: graphic.primitives, body, bounds };
  }
  let layout = cache.get(def);
  if (!layout) {
    layout = layoutOf(def, def.pins ?? []);
    cache.set(def, layout);
  }
  if (!only) return layout;
  const pins = layout.pins.filter((pin) => only.has(pin.pin.id));
  return { ...layout, pins, byId: Object.fromEntries(pins.map((pin) => [pin.pin.id, pin])) };
}

/**
 * Sheet columns, left to right, so a new schematic reads the way signals flow:
 * supplies → controllers → drivers / sensors / peripherals → motors and other loads.
 */
const COLUMN_X = [80, 420, 800, 1140];
const COLUMN_OF: Partial<Record<Category, number>> = { power: 0, connector: 0, controller: 1, driver: 2, sensor: 2, comms: 2, display: 2, passive: 2, motor: 3 };
/** The last column wraps into further columns at this height, so eighteen servos are a block, not a ribbon. */
const WRAP_Y = 700;
const WRAP_DX = 260;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function freeSlot(occupied: Box[], def: ModuleDef, columnX = COLUMN_X): { x: number; y: number } {
  const me = symbolLayout(def);
  const column = COLUMN_OF[def.category] ?? 3;
  const wraps = column === COLUMN_X.length - 1;
  for (let lane = 0; lane < (wraps ? 12 : 1); lane++) {
    const x = columnX[column] + lane * WRAP_DX;
    for (let y = 40; y < (wraps ? WRAP_Y : 20000); y += SCH.grid) {
      const r = placedBounds({ x, y }, me.bounds);
      if (!occupied.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0)) return { x, y };
    }
  }
  return { x: columnX[column], y: 40 };
}

const GAP = 20;
const placedBounds = (at: { x: number; y: number }, b: SymbolBounds): Box => ({ x0: at.x + b.x0, y0: at.y + b.y0, x1: at.x + b.x1, y1: at.y + b.y1 });
const boxAt = (at: { x: number; y: number }, layout: { bounds: SymbolBounds }): Box => {
  const box = placedBounds(at, layout.bounds);
  return { x0: box.x0 - GAP, y0: box.y0 - GAP, x1: box.x1 + GAP, y1: box.y1 + GAP };
};

/** First free position on the sheet for a new symbol of this module, in the column that suits its category. */
export function nextSchematicSlot(project: Project, lookup: ModuleLookup, def: ModuleDef): { x: number; y: number } {
  const occupied = project.parts
    .filter((p) => p.schematic)
    .map((p) => {
      const d = lookup(p.moduleId);
      return boxAt(p.schematic!, d ? symbolLayout(d) : { bounds: { x0: -SCH.stub, y0: -32, x1: SCH.minWidth + SCH.stub, y1: 210 } });
    });
  return freeSlot(occupied, def);
}

/** A fresh place for every symbol, in the columns a new sheet would have: what "Tidy up" stores. */
export function arrangeSchematic(project: Project, lookup: ModuleLookup): Record<string, { x: number; y: number }> {
  const occupied: Box[] = [];
  const places: Record<string, { x: number; y: number }> = {};
  const used = [...new Set(project.parts.flatMap((part) => {
    const def = lookup(part.moduleId);
    return def?.pins?.length ? [COLUMN_OF[def.category] ?? 3] : [];
  }))].sort((a, b) => a - b);
  const compactX = COLUMN_X.map((x, column) => used.includes(column) ? COLUMN_X[used.indexOf(column)] : x);
  for (const part of project.parts) {
    const def = lookup(part.moduleId);
    if (!def?.pins?.length) continue;
    const at = freeSlot(occupied, def, compactX);
    occupied.push(boxAt(at, symbolLayout(def)));
    places[part.id] = at;
  }
  return places;
}
