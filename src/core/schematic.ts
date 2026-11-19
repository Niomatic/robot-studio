import type { Category, ModuleDef, ModuleLookup, PartInstance, PinDef, Project } from './types';
import { resolvedSchematicAppearance } from './schematicAppearance';
import { normalizeTurn, turnedBox, turnedGraphic, type SymbolPrimitive, type SymbolSide, type SymbolTurn } from './symbols';
import { deviceSymbol } from './deviceSymbols';
import type { SymbolGraphicData } from './symbols';

/** Schematic sheet metrics (sheet units ≈ px at 100 % zoom). */
export const SCH = { pitch: 20, stub: 20, header: 30, bottom: 12, charWidth: 8.4, minWidth: 160, grid: 20 };
/**
 * A module box with a picture opens with a header (briefs 114, 121): the picture as a square avatar on the
 * left, the unit's title and what it is beside it, and nothing under the box — so it does not grow long.
 * The band is a whole number of grid steps, so the pins stay on the grid.
 */
export const PICTURE_BAND = 40;
/** The avatar's side, and the narrowest a box with one may be (room for its title beside it). */
export const AVATAR = 50;
const PICTURED_MIN_WIDTH = 220;
/**
 * The widest a module's box should be. A box is as wide as its longest pin name on each side, so a wider one
 * means pins named with sentences (the owner, 2026-11-15: half as wide). Agents are told; the catalogue keeps to it.
 */
export const WIDE_BOX = 240;
/** The size of the link to a programmed unit's code. */
export const CODE_LINK = { width: 54, height: 18 };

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
  /** Where the part's picture goes, a square at the top left of the box; only module boxes of parts that have one. */
  picture?: SymbolBounds;
  /** Where its title and what it is go, beside the picture. */
  title?: SymbolBounds;
  /** The link to its code, at the top right of the box: only a module that is programmed (brief 124). */
  code?: SymbolBounds;
  /** Where a two-terminal symbol's designator, value and captions are written, and its small picture drawn. */
  text?: SymbolText;
  /** Flipped left for right on its sheet: its pins and strokes, never its writing. */
  mirrored?: boolean;
  /**
   * A part drawn as its sub-components (brief 166, S3g): each one's own box (its layout, in its own frame) and where it stands
   * from the first. The layout around them holds all their pins and strokes where they stand, so what reads pins, strokes and
   * bounds needs to know nothing of them; `bundle` is the frame that keeps them together on the sheet.
   */
  units?: SymbolUnit[];
  bundle?: SymbolBounds;
}

/** One sub-component of a part as drawn: its number (1-based), its name, its box and where it stands from the first. */
export interface SymbolUnit { index: number; name: string; layout: SymbolLayout; dx: number; dy: number }

/** How far the bundle's frame stands off its sub-components, and the band at its top for the part's name. */
export const BUNDLE = { margin: 26, label: 34, gap: 60 };

/**
 * The writing of a two-terminal symbol: beside it when it stands upright, above and below it when it lies
 * (brief 136). Baselines in the symbol's frame; `caption` is the first of at most two lines, 13 apart.
 */
export interface SymbolText {
  anchor: 'start' | 'middle';
  x: number;
  ref: number;
  value: number;
  caption: number;
  /** A standard component's small picture (brief 134): 4 : 3, like the picture. */
  thumb: SymbolBounds;
}

const cache = new WeakMap<ModuleDef, SymbolLayout>();
const pictured = new WeakMap<ModuleDef, SymbolLayout>();

function layoutOf(def: ModuleDef, picture = false): SymbolLayout {
  const header = SCH.header + (picture ? PICTURE_BAND : 0);
  const left: PinDef[] = [];
  const right: PinDef[] = [];
  const top: PinDef[] = [];
  const bottom: PinDef[] = [];
  // In the order the project's symbol edit gives (brief 166, S3c), else the module's own.
  const order = def.schematicPinOrder;
  const rank = (pin: PinDef) => { const at = order ? order.indexOf(pin.id) : -1; return at < 0 ? Infinity : at; };
  const pinsInOrder = order ? [...def.pins ?? []].map((pin, i) => ({ pin, i })).sort((a, b) => rank(a.pin) - rank(b.pin) || a.i - b.i).map(({ pin }) => pin) : def.pins ?? [];
  for (const p of pinsInOrder) {
    if (p.side === 'left') left.push(p);
    else if (p.side === 'right') right.push(p);
    else if (p.side === 'top') top.push(p);
    else if (p.side === 'bottom') bottom.push(p);
    else (left.length <= right.length ? left : right).push(p);
  }
  // A one-sided symbol reads badly when it is very tall: balance it — unless its sides were chosen.
  if (!order && !right.length && left.length > 6) right.push(...left.splice(Math.ceil(left.length / 2)));

  // The box holds the longest name on each side, each pin counted on the side it is drawn on: a pin with no
  // side counted on both doubled the box (the owner's screenshot, 2026-11-15). Laid out with all the module's
  // pins, so a symbol does not change width with the pins shown. Pins on top and at the bottom stand a grid step
  // apart with their names written down the box, which makes room for the longest of them.
  const longest = (side: PinDef[]) => side.reduce((m, p) => Math.max(m, p.name.length), 0);
  const across = Math.max(top.length, bottom.length);
  const raw = Math.max(picture ? PICTURED_MIN_WIDTH : SCH.minWidth, (longest(left) + longest(right)) * SCH.charWidth + 44, across ? (across + 1) * SCH.pitch + 2 * SCH.grid : 0);
  const width = Math.ceil(raw / SCH.grid) * SCH.grid;
  const room = (side: PinDef[]) => side.length ? Math.ceil((longest(side) * SCH.charWidth + 14) / SCH.grid) * SCH.grid : 0;
  const topRoom = room(top), bottomRoom = room(bottom);
  const rows = Math.max(left.length, right.length, 1);
  const height = Math.ceil((header + topRoom + rows * SCH.pitch + SCH.bottom + bottomRoom) / SCH.grid) * SCH.grid;

  // A programmed unit links to its code from just above the top right of its box, on its designator's line:
  // inside, it took the room of a narrow box's title.
  const code = def.programmable ? { x0: width - CODE_LINK.width, y0: -8 - CODE_LINK.height - (top.length ? SCH.stub : 0), x1: width, y1: -8 - (top.length ? SCH.stub : 0) } : undefined;
  const pins: SymbolPin[] = [];
  left.forEach((pin, i) => pins.push({ pin, side: 'left', x: -SCH.stub, y: header + topRoom + i * SCH.pitch + SCH.pitch / 2 }));
  right.forEach((pin, i) => pins.push({ pin, side: 'right', x: width + SCH.stub, y: header + topRoom + i * SCH.pitch + SCH.pitch / 2 }));
  const startX = (count: number) => Math.round((width - (count - 1) * SCH.pitch) / 2 / SCH.grid) * SCH.grid;
  top.forEach((pin, i) => pins.push({ pin, side: 'top', x: startX(top.length) + i * SCH.pitch, y: -SCH.stub }));
  bottom.forEach((pin, i) => pins.push({ pin, side: 'bottom', x: startX(bottom.length) + i * SCH.pitch, y: height + SCH.stub }));
  const primitives: SymbolPrimitive[] = [
    { type: 'rect', x: 0, y: 0, width, height, strokeWidth: 1.6, fill: 'background' },
    ...pins.map(({ x, y, side }): SymbolPrimitive => side === 'top' || side === 'bottom'
      ? { type: 'line', x1: x, y1: side === 'top' ? 0 : height, x2: x, y2: y, strokeWidth: 1.6 }
      : { type: 'line', x1: side === 'left' ? 0 : width, y1: y, x2: x, y2: y, strokeWidth: 1.6 }),
  ];
  return { width, height, pins, byId: Object.fromEntries(pins.map((p) => [p.pin.id, p])), primitives,
    body: { x0: 0, y0: 0, x1: width, y1: height },
    // Its name and what it is sit under a plain box (below its bottom pins); a box with a picture carries them in its header.
    bounds: { x0: -SCH.stub - 12, y0: -32 - (top.length ? SCH.stub : 0), x1: width + SCH.stub + 12, y1: height + (picture ? 24 : 110) + (bottom.length ? SCH.stub + 8 : 0) },
    ...(code ? { code } : {}),
    ...(picture ? { picture: { x0: 8, y0: 8, x1: 8 + AVATAR, y1: 8 + AVATAR }, title: { x0: 18 + AVATAR, y0: 8, x1: width - 8, y1: 8 + AVATAR } } : {}),
  };
}

/**
 * The symbol of a module: a box with its pins left and right. With `only`, just those
 * pins are drawn (the sheet's "connected pins" view); full bounds and all anchor positions stay fixed.
 * With `picture`, a module box opens with a band for the part's picture and its pins sit lower.
 */
export function symbolLayout(def: ModuleDef, only?: Set<string>, picture = false, turn: SymbolTurn = 0, mirror = false, units?: Record<string, { dx: number; dy: number }>): SymbolLayout {
  if (def.units && def.units.length >= 2 && !def.schematicSymbol && !deviceSymbol(def)) return unitsLayout(def, only, picture, mirror, units);
  const layout = uprightLayout(def, only, picture, turn);
  return mirror && canMirror(def) ? mirrored(layout) : layout;
}

const unitDefs = new WeakMap<ModuleDef, ModuleDef[]>();

/** A module's sub-components as modules of their own pins, the same objects each time so that their layouts are kept. */
function unitModules(def: ModuleDef): ModuleDef[] {
  let kept = unitDefs.get(def);
  if (!kept) {
    kept = def.units!.map((_, i) => {
      const pins = def.pins!.filter((pin) => (pin.unit ?? 1) === i + 1);
      const ids = new Set(pins.map((pin) => pin.id));
      const { units: _units, ...rest } = def;
      return { ...rest, pins, ...(def.schematicPinOrder ? { schematicPinOrder: def.schematicPinOrder.filter((id) => ids.has(id)) } : {}) };
    });
    unitDefs.set(def, kept);
  }
  return kept;
}

const shifted = (box: SymbolBounds, dx: number, dy: number): SymbolBounds => ({ x0: box.x0 + dx, y0: box.y0 + dy, x1: box.x1 + dx, y1: box.y1 + dy });
const shiftPrimitive = (shape: SymbolPrimitive, dx: number, dy: number): SymbolPrimitive => shape.type === 'line'
  ? { ...shape, x1: shape.x1 + dx, y1: shape.y1 + dy, x2: shape.x2 + dx, y2: shape.y2 + dy }
  : shape.type === 'rect' ? { ...shape, x: shape.x + dx, y: shape.y + dy } : { ...shape, cx: shape.cx + dx, cy: shape.cy + dy };

/**
 * A part drawn as its sub-components (brief 166, S3g): each a box of its own pins — the first with the part's picture, if any —
 * where the part says it stands from the first, else in a row; all of them inside one bundle.
 */
function unitsLayout(def: ModuleDef, only: Set<string> | undefined, picture: boolean, mirror: boolean, places: Record<string, { dx: number; dy: number }> = {}): SymbolLayout {
  const units: SymbolUnit[] = [];
  let next = 0;
  unitModules(def).forEach((unitDef, i) => {
    if (!unitDef.pins!.length) return;
    const layout = symbolLayout(unitDef, only, picture && !units.length, 0, mirror);
    const place = places[String(i + 1)];
    // Unplaced, each stands right of the one before, a gap between their writing.
    const dx = units.length ? place?.dx ?? Math.ceil((next - layout.bounds.x0) / SCH.grid) * SCH.grid : 0;
    const dy = units.length ? place?.dy ?? 0 : 0;
    units.push({ index: i + 1, name: def.units![i], layout, dx, dy });
    next = Math.max(next, dx + layout.bounds.x1 + BUNDLE.gap);
  });
  const [first] = units;
  const pins = units.flatMap((unit) => unit.layout.pins.map((pin) => ({ ...pin, x: pin.x + unit.dx, y: pin.y + unit.dy })));
  const union = (boxes: SymbolBounds[]): SymbolBounds => ({ x0: Math.min(...boxes.map((box) => box.x0)), y0: Math.min(...boxes.map((box) => box.y0)), x1: Math.max(...boxes.map((box) => box.x1)), y1: Math.max(...boxes.map((box) => box.y1)) });
  // The frame holds every box with its pins' leads and the writing above it, and a band on top for the part's name.
  const reach = (unit: SymbolUnit) => {
    const { body } = unit.layout, top = unit.layout.pins.some((pin) => pin.side === 'top'), bottom = unit.layout.pins.some((pin) => pin.side === 'bottom');
    return shifted({ x0: body.x0 - SCH.stub, y0: body.y0 - 24 - (top ? SCH.stub : 0), x1: body.x1 + SCH.stub, y1: body.y1 + (bottom ? SCH.stub + 8 : 0) }, unit.dx, unit.dy);
  };
  const held = union(units.map(reach));
  const bundle = { x0: held.x0 - BUNDLE.margin, y0: held.y0 - BUNDLE.margin - BUNDLE.label, x1: held.x1 + BUNDLE.margin, y1: held.y1 + BUNDLE.margin };
  return {
    ...first.layout,
    pins, byId: Object.fromEntries(pins.map((pin) => [pin.pin.id, pin])),
    primitives: units.flatMap((unit) => unit.layout.primitives.map((shape) => shiftPrimitive(shape, unit.dx, unit.dy))),
    bounds: union([bundle, ...units.map((unit) => shifted(unit.layout.bounds, unit.dx, unit.dy))].map((box, i) => i ? { ...box, y1: Math.min(box.y1, bundle.y1) } : box)),
    units, bundle,
  };
}

const flips = new WeakMap<SymbolLayout, SymbolLayout>();

/**
 * A symbol flipped left for right (as Altium's X): its pins change sides and its strokes turn over, its writing
 * stays readable where it was — a box keeps its header, a two-terminal symbol its text — and its pins stay on the grid.
 */
function mirrored(layout: SymbolLayout): SymbolLayout {
  const kept = flips.get(layout);
  if (kept) return kept;
  const w = layout.width, fx = (x: number) => w - x;
  const flip = (box: SymbolBounds): SymbolBounds => ({ x0: fx(box.x1), y0: box.y0, x1: fx(box.x0), y1: box.y1 });
  const side = (s: SymbolSide): SymbolSide => s === 'left' ? 'right' : s === 'right' ? 'left' : s;
  const pins = layout.pins.map((pin) => ({ ...pin, x: fx(pin.x), side: side(pin.side) }));
  const out: SymbolLayout = {
    ...layout,
    pins,
    byId: Object.fromEntries(pins.map((pin) => [pin.pin.id, pin])),
    primitives: layout.primitives.map((shape): SymbolPrimitive => shape.type === 'line' ? { ...shape, x1: fx(shape.x1), x2: fx(shape.x2) }
      : shape.type === 'circle' ? { ...shape, cx: fx(shape.cx) } : { ...shape, x: fx(shape.x + shape.width) }),
    body: flip(layout.body),
    // A two-terminal symbol keeps its writing beside or under itself: its room stays where the writing is.
    bounds: layout.text ? layout.bounds : flip(layout.bounds),
    mirrored: true,
  };
  flips.set(layout, out);
  return out;
}

function uprightLayout(def: ModuleDef, only: Set<string> | undefined, picture: boolean, turn: SymbolTurn): SymbolLayout {
  const device = !def.schematicSymbol && deviceSymbol(def);
  if (device) {
    const pins = device.pins.map(({ pinId, ...at }) => ({ ...at, pin: def.pins!.find((pin) => pin.id === pinId)! }));
    const labelRight = Math.max(device.width + 40, ...pins.map(({ pin, side }) => (side === 'top' || side === 'bottom') && pin.name !== pin.id ? 80 + pin.name.length * SCH.charWidth : 0));
    return { width: device.width, height: device.height, pins, byId: Object.fromEntries(pins.map((pin) => [pin.pin.id, pin])), primitives: device.primitives,
      body: device.body, bounds: { x0: -40, y0: -32, x1: labelRight, y1: device.height + 110 }, device: device.device, deviceCaption: device.caption, source: device.source };
  }
  if (def.schematicSymbol) {
    const kind = def.schematicSymbol.kind;
    const connector = kind.startsWith('connector');
    // A two-terminal symbol turns, and a connector (brief 166, S3c): its column of pins lies as a row. A module's box keeps upright.
    const quarter = turn;
    const upright = turnedGraphic(kind, 0), graphic = turnedGraphic(kind, quarter);
    const pins = graphic.pins.map(({ pinId, ...at }) => ({ ...at, pin: def.pins!.find((pin) => pin.id === pinId)! }));
    const byId = Object.fromEntries(pins.map((pin) => [pin.pin.id, pin]));
    if (connector) {
      return { width: graphic.width, height: graphic.height, pins, byId, primitives: graphic.primitives, body: turnedBox({ x0: 30, y0: 30, x1: 50, y1: upright.height - 30 }, upright.width, upright.height, quarter),
        bounds: { x0: -24, y0: -24, x1: graphic.width + 40, y1: graphic.height + 60 } };
    }
    const body = turnedBox(kind === 'resistor' ? { x0: 32, y0: 10, x1: 48, y1: 50 } : kind === 'inductor' ? { x0: 36, y0: 10, x1: 48, y1: 50 } : { x0: 22, y0: 22, x1: 58, y1: 38 }, upright.width, upright.height, quarter);
    if (quarter % 180 === 0) {
      // Upright: the writing stands beside the symbol.
      const text: SymbolText = { anchor: 'start', x: 66, ref: 9, value: 29, caption: 45, thumb: { x0: 66, y0: 63, x1: 98, y1: 87 } };
      return { width: graphic.width, height: graphic.height, pins, byId, primitives: graphic.primitives, body, bounds: { x0: -8, y0: -16, x1: graphic.width + 110, y1: graphic.height + 30 }, text };
    }
    // Lying: the designator above the symbol, the value, captions and picture below it, about its middle.
    const middle = graphic.width / 2, value = body.y1 + 20;
    const text: SymbolText = { anchor: 'middle', x: middle, ref: body.y0 - 8, value, caption: value + 16, thumb: { x0: middle - 16, y0: value + 35, x1: middle + 16, y1: value + 59 } };
    return { width: graphic.width, height: graphic.height, pins, byId, primitives: graphic.primitives, body, bounds: { x0: middle - 70, y0: Math.min(-8, text.ref - 16), x1: middle + 70, y1: text.thumb.y1 + 4 }, text };
  }
  const store = picture ? pictured : cache;
  let layout = store.get(def);
  if (!layout) {
    layout = layoutOf(def, picture);
    store.set(def, layout);
  }
  if (!only) return layout;
  const pins = layout.pins.filter((pin) => only.has(pin.pin.id));
  return { ...layout, pins, byId: Object.fromEntries(pins.map((pin) => [pin.pin.id, pin])) };
}

/** A module whose box is wider than WIDE_BOX: how wide, and the longest pin names, which make it so. */
export function wideBox(def: ModuleDef): { width: number; pins: string[] } | null {
  const width = def.pins?.length ? symbolLayout(def).width : 0;
  if (width <= WIDE_BOX) return null;
  return { width, pins: [...new Set(def.pins!.map((pin) => pin.name))].sort((a, b) => b.length - a.length).slice(0, 3) };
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

/** The picture a part's symbol shows: its own or its group's image, on a module box only. */
export function schematicPicture(project: Project, lookup: ModuleLookup, part: PartInstance): string | undefined {
  const def = lookup(part.moduleId);
  if (!def?.pins?.length || def.schematicSymbol || deviceSymbol(def)) return undefined;
  return resolvedSchematicAppearance(project, lookup, { kind: 'part', id: part.id }).imageDataUrl ?? undefined;
}

/**
 * What the header of a box with a picture says (brief 121): a friendly title — the part's own, or its name —
 * and, under it, what it exactly is (the module), unless that is the title already.
 */
export function schematicTitle(part: PartInstance, def: ModuleDef): { title: string; detail?: string } {
  const title = part.schematicAppearance?.title ?? part.name;
  return title === def.name ? { title } : { title, detail: def.name };
}

/** How far a part's symbol is turned on its sheet. */
export const symbolTurn = (part: Pick<PartInstance, 'schematic'>): SymbolTurn => normalizeTurn(part.schematic?.rotation);

/** Whether a module's symbol can be turned: a two-terminal standard symbol (resistor, capacitor, inductor). */
export const canTurn = (def: ModuleDef | undefined): boolean => !!def?.schematicSymbol;

/** Whether a part's symbol is flipped left for right on its sheet. */
export const symbolMirror = (part: Pick<PartInstance, 'schematic'>): boolean => part.schematic?.mirror === true;

/** Whether a module's symbol can be mirrored: a box, a connector or a two-terminal symbol — not a motor's or a battery's drawing. */
export const canMirror = (def: ModuleDef | undefined): boolean => !!def?.pins?.length && (!!def.schematicSymbol || !deviceSymbol(def));

/** The pins of a part marked "not connected" on purpose (a no-connect flag, as KiCad's and Altium's). */
export const noConnectPins = (part: Pick<PartInstance, 'schematic'>): ReadonlySet<string> => new Set(part.schematic?.noConnect ?? []);

/** A part's symbol as its sheet draws it: with the band for its picture when it has one, turned as it is turned. */
export function partSymbolLayout(project: Project, lookup: ModuleLookup, part: PartInstance, only?: Set<string>): SymbolLayout | null {
  const def = lookup(part.moduleId);
  return def?.pins?.length ? symbolLayout(def, only, !!schematicPicture(project, lookup, part), symbolTurn(part), symbolMirror(part), part.schematic?.units) : null;
}

function freeSlot(occupied: Box[], def: ModuleDef, columnX = COLUMN_X, me = symbolLayout(def), accept?: (at: { x: number; y: number }) => boolean): { x: number; y: number } {
  const column = COLUMN_OF[def.category] ?? 3;
  const wraps = column === COLUMN_X.length - 1;
  for (let lane = 0; lane < (wraps ? 12 : 1); lane++) {
    const x = columnX[column] + lane * WRAP_DX;
    for (let y = 40; y < (wraps ? WRAP_Y : 20000); y += SCH.grid) {
      const r = placedBounds({ x, y }, me.bounds);
      if (!occupied.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0) && (!accept || accept({ x, y }))) return { x, y };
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

/**
 * First free position on the sheet for a new symbol of this module, in the column that suits its category.
 * `accept` may turn a free place down: a place where a pin would rest on a wire, say.
 */
export function nextSchematicSlot(project: Project, lookup: ModuleLookup, def: ModuleDef, accept?: (at: { x: number; y: number }) => boolean): { x: number; y: number } {
  const occupied = project.parts
    .filter((p) => p.schematic)
    .map((p) => boxAt(p.schematic!, partSymbolLayout(project, lookup, p) ?? { bounds: { x0: -SCH.stub, y0: -32, x1: SCH.minWidth + SCH.stub, y1: 210 } }));
  return freeSlot(occupied, def, COLUMN_X, symbolLayout(def), accept);
}

/** Where a symbol of this module stands so that its body is centred on `point`, on the grid (brief 166: added where the person pointed). */
export function symbolOriginAt(def: ModuleDef, point: { x: number; y: number }): { x: number; y: number } {
  const { body } = symbolLayout(def);
  const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;
  return { x: snap(point.x - (body.x0 + body.x1) / 2), y: snap(point.y - (body.y0 + body.y1) / 2) };
}

/**
 * The free place nearest `at` for a new symbol of this module: `at` itself when its box covers no other symbol and
 * `accept` takes it, else the nearest such place on the grid within 40 steps; null when there is none.
 */
export function schematicSlotNear(project: Project, lookup: ModuleLookup, def: ModuleDef, at: { x: number; y: number }, accept?: (at: { x: number; y: number }) => boolean): { x: number; y: number } | null {
  const occupied = project.parts
    .filter((p) => p.schematic)
    .map((p) => boxAt(p.schematic!, partSymbolLayout(project, lookup, p) ?? { bounds: { x0: -SCH.stub, y0: -32, x1: SCH.minWidth + SCH.stub, y1: 210 } }));
  const me = symbolLayout(def);
  const free = (p: { x: number; y: number }) => {
    const r = placedBounds(p, me.bounds);
    return !occupied.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0) && (!accept || accept(p));
  };
  const x = Math.round(at.x / SCH.grid) * SCH.grid, y = Math.round(at.y / SCH.grid) * SCH.grid;
  for (let ring = 0; ring <= 40; ring++) {
    const steps: [number, number][] = [];
    for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) steps.push([dx, dy]);
    steps.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2));
    for (const [dx, dy] of steps) {
      const place = { x: x + dx * SCH.grid, y: y + dy * SCH.grid };
      if (free(place)) return place;
    }
  }
  return null;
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
    const layout = partSymbolLayout(project, lookup, part);
    if (!def || !layout) continue;
    const at = freeSlot(occupied, def, compactX, layout);
    occupied.push(boxAt(at, layout));
    places[part.id] = at;
  }
  return places;
}
