import type { PinDef } from './types';

export type SymbolSide = 'left' | 'right' | 'top' | 'bottom';
export type SchematicSymbolKind = 'resistor' | 'capacitor' | 'capacitor-polarized' | 'inductor' | 'connector-2' | 'connector-3' | 'test-point';
/** capacitor-polarized binds terminal 1 to + and terminal 2 to −, independent of array order. */
export interface SchematicSymbol { kind: SchematicSymbolKind; value: string }

export type SymbolPrimitive =
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; strokeWidth: number }
  | { type: 'circle'; cx: number; cy: number; radius: number; strokeWidth: number; fill: 'none' | 'foreground' | 'background' }
  | { type: 'rect'; x: number; y: number; width: number; height: number; strokeWidth: number; fill: 'none' | 'foreground' | 'background' };

export interface SymbolGraphicData {
  /** Graphic viewport in sheet units, +Y down; text extents are handled by the sheet. */
  width: number;
  height: number;
  /** Complete symbol strokes, including leads; do not add generic box pin stubs. */
  primitives: readonly SymbolPrimitive[];
  /** Real module pin IDs; all terminals stay visible even in connected-pins mode. */
  pins: readonly { pinId: string; x: number; y: number; side: SymbolSide }[];
  source: { libraryId: string; url: string; author: string; license: string; licenseUrl: string; sourceSha256: string; modifications: string };
}

const line = (x1: number, y1: number, x2: number, y2: number, strokeWidth = 1.6): SymbolPrimitive => ({ type: 'line', x1, y1, x2, y2, strokeWidth });
const rect = (x: number, y: number, width: number, height: number, fill: 'none' | 'foreground' | 'background' = 'none', strokeWidth = 1.6): SymbolPrimitive => ({ type: 'rect', x, y, width, height, fill, strokeWidth });
const source = (libraryId: string, file: string, sourceSha256: string): SymbolGraphicData['source'] => ({
  libraryId, url: `https://gitlab.com/kicad/libraries/kicad-symbols/-/blob/master/${file}.kicad_sym`,
  author: 'KiCad Library Team', license: 'CC-BY-SA-4.0 WITH KiCad-libraries-exception',
  licenseUrl: 'https://www.kicad.org/libraries/license/', sourceSha256,
  modifications: 'Extracted from the installed KiCad 10.0 library; scaled to 20 sheet units per 2.54 mm. R/C bodies are vertical with pin 1 at the top and pin 2 at the bottom; labels omitted.',
});
const device = (id: string) => source(`Device:${id}`, 'Device', 'beff265799f83e87b41fde2d56a384e48c191e66bfbb3b06e404501cfd3fc149');
const terminals: SymbolGraphicData['pins'] = [
  { pinId: '1', x: 40, y: 0, side: 'top' }, { pinId: '2', x: 40, y: 60, side: 'bottom' },
];

function connector(count: 2 | 3): SymbolGraphicData {
  return {
    width: 60, height: 60 + count * 20,
    primitives: [
      rect(30, 30, 20, count * 20, 'background', 2),
      ...Array.from({ length: count }, (_, i) => [line(0, 40 + i * 20, 30, 40 + i * 20), rect(30, 39 + i * 20, 10, 2, 'none', 1.2)]).flat(),
    ],
    pins: Array.from({ length: count }, (_, i) => ({ pinId: String(i + 1), x: 0, y: 40 + i * 20, side: 'left' })),
    source: source(`Connector_Generic:Conn_01x0${count}`, 'Connector_Generic', '1ae3b346fe1c4e874fecb72abc7df4e94a253780db183439dbfefc4e2ff3a0be'),
  };
}

// The four bumps of KiCad's Device:L. Each half circle is drawn as short strokes, so every reader of line / circle / rect draws it.
const r2 = (value: number) => Math.round(value * 100) / 100;
const bumps: SymbolPrimitive[] = [15, 25, 35, 45].flatMap((cy) => Array.from({ length: 8 }, (_, k) => {
  const a = -Math.PI / 2 + k * Math.PI / 8, b = a + Math.PI / 8;
  return line(r2(40 + 5 * Math.cos(a)), r2(cy + 5 * Math.sin(a)), r2(40 + 5 * Math.cos(b)), r2(cy + 5 * Math.sin(b)), 2);
}));

// Adapted vector data retains KiCad's attribution/license; no SVG text or external assets are executed.
const graphics: Record<SchematicSymbolKind, SymbolGraphicData> = {
  resistor: {
    width: 80, height: 60, pins: terminals, source: device('R'),
    primitives: [line(40, 0, 40, 10), rect(32, 10, 16, 40, 'none', 2), line(40, 50, 40, 60)],
  },
  capacitor: {
    width: 80, height: 60, pins: terminals, source: device('C'),
    primitives: [line(40, 0, 40, 22), line(24, 24, 56, 24, 4), line(24, 36, 56, 36, 4), line(40, 38, 40, 60)],
  },
  'capacitor-polarized': {
    width: 80, height: 60, pins: terminals, source: device('C_Polarized'),
    primitives: [line(40, 0, 40, 22), rect(22, 22, 36, 4), rect(22, 34, 36, 4, 'foreground'), line(40, 38, 40, 60), line(50, 8, 50, 16), line(46, 12, 54, 12)],
  },
  inductor: { width: 80, height: 60, pins: terminals, source: device('L'), primitives: [line(40, 0, 40, 10), ...bumps, line(40, 50, 40, 60)] },
  'connector-2': connector(2),
  'connector-3': connector(3),
  // KiCad's Connector:TestPoint: a ring on a short lead, its one pin below (brief 159).
  'test-point': {
    width: 40, height: 40, pins: [{ pinId: '1', x: 20, y: 40, side: 'bottom' }],
    source: source('Connector:TestPoint', 'Connector', '1596718c70ff14cc217a9297dcb48bad23bdffcca0881600e9e66be16953bf59'),
    primitives: [line(20, 40, 20, 20), { type: 'circle', cx: 20, cy: 14, radius: 6, strokeWidth: 1.6, fill: 'none' }],
  },
};

export const symbolGraphic = (kind: SchematicSymbolKind): SymbolGraphicData => graphics[kind];

/** How far a symbol is turned on its sheet, clockwise as it is seen, in quarter turns (brief 138). */
export type SymbolTurn = 0 | 90 | 180 | 270;
export const SYMBOL_TURNS: readonly SymbolTurn[] = [0, 90, 180, 270];
export const normalizeTurn = (raw: unknown): SymbolTurn => (SYMBOL_TURNS.includes(raw as SymbolTurn) ? (raw as SymbolTurn) : 0);

const SIDES: SymbolSide[] = ['top', 'right', 'bottom', 'left'];

/**
 * A point of a graphic `width` × `height` after the graphic was turned: the frame stays the top-left corner
 * of what is drawn, so a turned graphic is `height` × `width` for a quarter turn. Pins stay on the grid.
 */
export function turnedPoint(x: number, y: number, width: number, height: number, turn: SymbolTurn): [number, number] {
  return turn === 90 ? [height - y, x] : turn === 180 ? [width - x, height - y] : turn === 270 ? [y, width - x] : [x, y];
}

/** A box of the graphic, turned with it. */
export function turnedBox(box: { x0: number; y0: number; x1: number; y1: number }, width: number, height: number, turn: SymbolTurn): { x0: number; y0: number; x1: number; y1: number } {
  const [ax, ay] = turnedPoint(box.x0, box.y0, width, height, turn), [bx, by] = turnedPoint(box.x1, box.y1, width, height, turn);
  return { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) };
}

const turned = new Map<string, SymbolGraphicData>();

/** A standard symbol as it is drawn when turned: its strokes, its pins with the side each now leaves by, its size. */
export function turnedGraphic(kind: SchematicSymbolKind, turn: SymbolTurn): SymbolGraphicData {
  const upright = graphics[kind];
  if (!turn) return upright;
  const key = `${kind}:${turn}`;
  let graphic = turned.get(key);
  if (!graphic) {
    const { width, height } = upright;
    const at = (x: number, y: number) => turnedPoint(x, y, width, height, turn);
    graphic = {
      ...upright,
      width: turn === 180 ? width : height,
      height: turn === 180 ? height : width,
      primitives: upright.primitives.map((shape): SymbolPrimitive => {
        if (shape.type === 'line') { const [x1, y1] = at(shape.x1, shape.y1), [x2, y2] = at(shape.x2, shape.y2); return { ...shape, x1, y1, x2, y2 }; }
        if (shape.type === 'circle') { const [cx, cy] = at(shape.cx, shape.cy); return { ...shape, cx, cy }; }
        const box = turnedBox({ x0: shape.x, y0: shape.y, x1: shape.x + shape.width, y1: shape.y + shape.height }, width, height, turn);
        return { ...shape, x: box.x0, y: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0 };
      }),
      pins: upright.pins.map((pin) => { const [x, y] = at(pin.x, pin.y); return { pinId: pin.pinId, x, y, side: SIDES[(SIDES.indexOf(pin.side) + turn / 90) % 4] }; }),
    };
    turned.set(key, graphic);
  }
  return graphic;
}

/** A symbol is opt-in; rejecting unmatched pin IDs prevents a plausible-looking miswired drawing. */
export function normalizeSchematicSymbol(raw: unknown, pins: readonly Pick<PinDef, 'id'>[] = []): SchematicSymbol | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('schematicSymbol must contain a supported kind and a value.');
  const { kind, value } = raw as Record<string, unknown>;
  if (typeof kind !== 'string' || !Object.hasOwn(graphics, kind)) throw new Error('Unsupported schematic symbol kind.');
  if (typeof value !== 'string' || !value.trim() || value.length > 80 || /[\x00-\x1f\x7f]/.test(value)) throw new Error('Schematic symbol value must be text of 1–80 characters without control characters.');
  const graphic = graphics[kind as SchematicSymbolKind];
  const required = graphic.pins.map((pin) => pin.pinId);
  if (pins.length !== required.length || new Set(pins.map((pin) => pin.id)).size !== required.length || required.some((id) => !pins.some((pin) => pin.id === id))) {
    throw new Error(`${kind} requires exactly the module pin IDs ${required.join(', ')}.`);
  }
  return { kind: kind as SchematicSymbolKind, value: value.trim() };
}
