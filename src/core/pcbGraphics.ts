import { pcbConfiguration } from './pcbConfiguration';
import { normalizePcbPolygon } from './pcbZoneGeometry';
import type { Issue, Pcb, Vec2 } from './types';

/**
 * What is drawn on the board's silkscreen and solder mask (brief 155), as Altium's overlay and solder layers hold it.
 * On a silkscreen layer a graphic is printed ink. On a mask layer it is an opening: the mask is taken away there, and
 * the copper under it is left bare (a filled shape opens its area, a stroke a strip as wide as the stroke).
 */
export const PCB_GRAPHIC_LAYERS = ['top-silk', 'bottom-silk', 'top-mask', 'bottom-mask', 'drawing'] as const;
export type PcbGraphicLayer = typeof PCB_GRAPHIC_LAYERS[number];
export const PCB_GRAPHIC_KINDS = ['line', 'rect', 'circle', 'polygon', 'text', 'dimension'] as const;
export type PcbGraphicKind = typeof PCB_GRAPHIC_KINDS[number];

interface GraphicBase {
  id: string; layer: PcbGraphicLayer;
  /** The stroke, mm: a line's width, an outline's, a text's stroke; 0 on a filled shape draws no outline. */
  width: number;
  locked?: boolean;
}
export type PcbGraphic = GraphicBase & (
  | { kind: 'line'; points: Vec2[] }
  | { kind: 'rect'; from: Vec2; to: Vec2; filled: boolean }
  | { kind: 'circle'; center: Vec2; radius: number; filled: boolean }
  | { kind: 'polygon'; points: Vec2[]; filled: boolean }
  /** `height` is the height of a capital letter, mm; text on a bottom layer is written mirrored, to read from below. */
  | { kind: 'text'; at: Vec2; text: string; height: number; rotation: number; /** 'left': `at` is where the text starts (notes that line up); absent, its centre. */ justify?: 'left' }
  /**
   * A dimension on the fabrication drawing (brief 159): the distance from `from` to `to`, drawn `offset` mm to the left of
   * that direction as the board is seen (above a left-to-right one), its value written with `height` mm text.
   */
  | { kind: 'dimension'; from: Vec2; to: Vec2; offset: number; height: number }
);

/** The mask round pads and vias: `expansion` is how far its opening stands off a pad, `minWeb` the narrowest web kept between openings. */
export interface PcbMaskSettings { expansion: number; minWeb: number; tentVias: boolean }
/** KiCad's own defaults: openings the size of the pad (a board house adds its own), vias covered. */
export const DEFAULT_PCB_MASK: PcbMaskSettings = { expansion: 0, minWeb: 0, tentVias: true };

/** Common board-house minima for legible print (JLCPCB 0.15 mm line and 1 mm text, PCBWay 0.15 mm and 0.8 mm). */
export const SILK_MIN_LINE = .15, SILK_MIN_TEXT = .8;
export const MAX_PCB_GRAPHICS = 2048;

export const isMaskLayer = (layer: PcbGraphicLayer): boolean => layer.endsWith('-mask');
/** The fabrication drawing (KiCad's Dwgs.User, an Altium mechanical layer): dimensions and notes for the maker, never made. */
export const isDrawingLayer = (layer: PcbGraphicLayer): boolean => layer === 'drawing';
/** How far past the board the drawing may reach, mm: room for its dimensions and notes. */
export const DRAWING_MARGIN = 80;
export const graphicSide = (layer: PcbGraphicLayer): 'top' | 'bottom' => layer.startsWith('bottom') ? 'bottom' : 'top';
export const pcbGraphicLayerName = (layer: PcbGraphicLayer): string => ({ 'top-silk': 'Top silkscreen', 'bottom-silk': 'Bottom silkscreen', 'top-mask': 'Top solder mask', 'bottom-mask': 'Bottom solder mask', drawing: 'Fabrication drawing' })[layer];
/** Which characters KiCad's stroke font draws: Latin, Greek, Cyrillic and a few signs an engineer marks a board with. */
export const PRINTABLE = /^[\x20-\x7E -ɏͰ-ϿЀ-ӿΩ←-↓≤≥]+$/;

function fail(message: string): never { throw new Error(message); }
function object(value: unknown, keys: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => !keys.includes(key))) fail(`${label} has unsupported fields or is not an object.`);
}
function number(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(`${label} must be between ${min} and ${max}.`);
  return value;
}
type Area = Pick<Pcb, 'width' | 'height'> & { margin?: number };
function point(value: unknown, label: string, pcb?: Area): Vec2 {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((n) => typeof n === 'number' && Number.isFinite(n))) fail(`${label} must be [x, y] in board mm.`);
  // Kept to the nanometre, so arithmetic on a position leaves no float noise in the file.
  const at = [+(+value[0]).toFixed(6), +(+value[1]).toFixed(6)] as Vec2, m = (pcb?.margin ?? 0) + 1e-6;
  if (pcb && (at[0] < -m || at[1] < -m || at[0] > pcb.width + m || at[1] > pcb.height + m)) fail(pcb.margin ? `${label} must lie within ${pcb.margin} mm of the board.` : `${label} must lie on the board (0–${pcb.width} × 0–${pcb.height} mm).`);
  return at;
}
function points(value: unknown, min: number, label: string, pcb?: Area): Vec2[] {
  if (!Array.isArray(value) || value.length < min || value.length > 512) fail(`${label} must have ${min}–512 points.`);
  return value.map((item, i) => point(item, `${label} point ${i + 1}`, pcb));
}

/** One graphic, checked as a command or a saved board takes it; omitted fields take their usual values. */
export function normalizePcbGraphic(value: unknown, pcb?: Pick<Pcb, 'width' | 'height'>): PcbGraphic {
  const shapeKeys = { line: ['points'], rect: ['from', 'to', 'filled'], circle: ['center', 'radius', 'filled'], polygon: ['points', 'filled'], text: ['at', 'text', 'height', 'rotation', 'justify'], dimension: ['from', 'to', 'offset', 'height'] } as const;
  const kind = (value as { kind?: unknown } | null)?.kind;
  if (!PCB_GRAPHIC_KINDS.includes(kind as PcbGraphicKind)) fail(`A board graphic's kind must be one of ${PCB_GRAPHIC_KINDS.join(', ')}.`);
  object(value, ['id', 'layer', 'kind', 'width', 'locked', ...shapeKeys[kind as PcbGraphicKind]], 'Board graphic');
  if (typeof value.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(value.id)) fail('A board graphic ID must start with a letter and hold only letters, digits, dots, dashes or underscores.');
  if (!PCB_GRAPHIC_LAYERS.includes(value.layer as PcbGraphicLayer)) fail(`A board graphic's layer must be one of ${PCB_GRAPHIC_LAYERS.join(', ')}.`);
  if (value.locked !== undefined && typeof value.locked !== 'boolean') fail('A board graphic lock must be true or false.');
  const base = { id: value.id, layer: value.layer as PcbGraphicLayer, ...(value.locked ? { locked: true } : {}) };
  if (kind === 'dimension' && !isDrawingLayer(base.layer)) fail('A dimension belongs on the fabrication drawing (layer "drawing").');
  // The drawing may reach past the board, where its dimensions and notes stand.
  if (pcb && isDrawingLayer(base.layer)) pcb = { width: pcb.width, height: pcb.height, margin: DRAWING_MARGIN } as Area;
  const filled = value.filled === undefined ? kind !== 'line' && isMaskLayer(base.layer) : value.filled;
  if (typeof filled !== 'boolean') fail('Whether a board graphic is filled must be true or false.');
  const stroke = (fallback: number, min: number) => number(value.width ?? fallback, min, 10, 'Board graphic width (mm)');
  switch (kind as PcbGraphicKind) {
    case 'line': return { ...base, kind: 'line', points: points(value.points, 2, 'Line', pcb), width: stroke(SILK_MIN_LINE, .05) };
    case 'rect': {
      const a = point(value.from, 'Rectangle corner', pcb), b = point(value.to, 'Rectangle corner', pcb);
      if (Math.abs(a[0] - b[0]) < .01 || Math.abs(a[1] - b[1]) < .01) fail('A rectangle needs two corners apart in both directions.');
      return { ...base, kind: 'rect', from: [Math.min(a[0], b[0]), Math.min(a[1], b[1])], to: [Math.max(a[0], b[0]), Math.max(a[1], b[1])], filled, width: stroke(filled ? 0 : SILK_MIN_LINE, filled ? 0 : .05) };
    }
    case 'circle': {
      const center = point(value.center, 'Circle centre', pcb), radius = number(value.radius, .05, 500, 'Circle radius (mm)');
      if (pcb && !isDrawingLayer(base.layer) && (center[0] - radius < -1e-6 || center[1] - radius < -1e-6 || center[0] + radius > pcb.width + 1e-6 || center[1] + radius > pcb.height + 1e-6)) fail('A circle must lie on the board.');
      return { ...base, kind: 'circle', center, radius, filled, width: stroke(filled ? 0 : SILK_MIN_LINE, filled ? 0 : .05) };
    }
    case 'polygon': {
      const outer = normalizePcbPolygon({ outer: points(value.points, 3, 'Polygon', pcb), holes: [] }, isDrawingLayer(base.layer) ? undefined : pcb).outer;
      return { ...base, kind: 'polygon', points: outer, filled, width: stroke(filled ? 0 : SILK_MIN_LINE, filled ? 0 : .05) };
    }
    case 'text': {
      if (typeof value.text !== 'string' || !value.text.trim() || value.text.length > 120) fail('Board text must be 1–120 characters.');
      if (!PRINTABLE.test(value.text)) fail('Board text may hold Latin, Greek and Cyrillic letters, digits, signs and Ω ° ± µ ≤ ≥ arrows: what KiCad\'s font prints.');
      const height = number(value.height ?? 1, .3, 50, 'Text height (mm)');
      const rotation = ((number(value.rotation ?? 0, -360, 360, 'Text rotation (degrees)') % 360) + 360) % 360;
      if (value.justify !== undefined && value.justify !== 'left' && value.justify !== 'center') fail('Text is justified left or centre.');
      // Mirrored, KiCad turns justification round too: left-justified text is for the top side and the drawing.
      if (value.justify === 'left' && graphicSide(base.layer) === 'bottom') fail('Left-justified text is for the top side and the drawing; on the bottom it is centred.');
      const justify = value.justify === 'left' ? { justify: 'left' as const } : {};
      return { ...base, kind: 'text', at: point(value.at, 'Text position', pcb), text: value.text, height, rotation, ...justify, width: number(value.width ?? Math.max(.1, +(height * .15).toFixed(3)), .05, height / 3, `Text stroke (mm, at most a third of its ${height} mm height)`) };
    }
    case 'dimension': {
      const from = point(value.from, 'Dimension start', pcb), to = point(value.to, 'Dimension end', pcb);
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < .1) fail('A dimension measures two points at least 0.1 mm apart.');
      const offset = +number(value.offset ?? 5, -DRAWING_MARGIN, DRAWING_MARGIN, 'Dimension offset (mm)').toFixed(4), height = number(value.height ?? 1, .5, 10, 'Dimension text height (mm)');
      return { ...base, kind: 'dimension', from, to, offset, height, width: number(value.width ?? .15, .05, 1, 'Dimension line width (mm)') };
    }
  }
}

export function normalizePcbGraphics(value: unknown, pcb?: Pick<Pcb, 'width' | 'height'>): PcbGraphic[] {
  if (!Array.isArray(value) || value.length > MAX_PCB_GRAPHICS) fail(`Board graphics must be a list of at most ${MAX_PCB_GRAPHICS}.`);
  const seen = new Set<string>();
  return value.map((item) => {
    const graphic = normalizePcbGraphic(item, pcb);
    if (seen.has(graphic.id)) fail(`Board graphic ID ${graphic.id} is used twice.`);
    seen.add(graphic.id);
    return graphic;
  });
}

export function normalizePcbMask(value: unknown): PcbMaskSettings {
  object(value, ['expansion', 'minWeb', 'tentVias'], 'Solder mask settings');
  const input = { ...DEFAULT_PCB_MASK, ...value };
  if (typeof input.tentVias !== 'boolean') fail('Whether vias are covered by the mask must be true or false.');
  return { expansion: number(input.expansion, 0, 1, 'Mask expansion (mm)'), minWeb: number(input.minWeb, 0, 1, 'Minimum mask web (mm)'), tentVias: input.tentVias };
}

export const pcbMask = (pcb: Pcb): PcbMaskSettings => ({ ...DEFAULT_PCB_MASK, ...pcb.mask });

/** About how wide KiCad's stroke font writes a line of text: its glyphs advance some 0.85 of their height. */
export const textLength = (graphic: { text: string; height: number }): number => graphic.text.length * graphic.height * .85;

/** The corners of a text's box, turned with it, about its centre (KiCad centres text on its position). */
export function textCorners(graphic: Extract<PcbGraphic, { kind: 'text' }>): Vec2[] {
  const w = textLength(graphic) / 2, h = graphic.height * .7, a = -graphic.rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), from = graphic.justify === 'left' ? 0 : -w, to = from + 2 * w;
  return ([[from, -h], [to, -h], [to, h], [from, h]] as Vec2[]).map(([x, y]) => [graphic.at[0] + x * c - y * s, graphic.at[1] + x * s + y * c]);
}

type Dimension = Extract<PcbGraphic, { kind: 'dimension' }>;

/**
 * A dimension as it is drawn, as KiCad draws an aligned one: the dimension line `offset` mm to the left of from → to, the
 * extension lines from just off the measured points to just past that line, its value over its middle, kept upright.
 */
export function dimensionGeometry(graphic: Dimension) {
  const dx = graphic.to[0] - graphic.from[0], dy = graphic.to[1] - graphic.from[1], length = Math.hypot(dx, dy) || 1;
  const n: Vec2 = [dy / length, -dx / length], side = graphic.offset < 0 ? -1 : 1;
  const along = (point: Vec2, by: number): Vec2 => [point[0] + n[0] * by, point[1] + n[1] * by];
  const a = along(graphic.from, graphic.offset), b = along(graphic.to, graphic.offset);
  const gap = Math.min(.5, Math.abs(graphic.offset)), past = .6 * side;
  let angle = Math.atan2(-dy, dx) * 180 / Math.PI;
  if (angle <= -90) angle += 180; else if (angle > 90) angle -= 180;
  const middle: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return {
    a, b, length,
    extensions: [[along(graphic.from, gap * side), along(a, past)], [along(graphic.to, gap * side), along(b, past)]] as [Vec2, Vec2][],
    text: along(middle, side * (graphic.height * .8 + graphic.width)), angle,
  };
}

/** A measured length as the drawing writes it, in the board's units: "50 mm", "1969 mil", "1.969 in". */
export function dimensionLabel(length: number, units: 'mm' | 'mil' | 'in' = 'mm'): string {
  return units === 'mil' ? `${+(length / .0254).toFixed(0)} mil` : units === 'in' ? `${+(length / 25.4).toFixed(3)} in` : `${+length.toFixed(2)} mm`;
}

function dimensionCorners(graphic: Dimension): Vec2[] {
  const { a, b, text, angle } = dimensionGeometry(graphic), half = dimensionLabel(Math.hypot(graphic.to[0] - graphic.from[0], graphic.to[1] - graphic.from[1])).length * graphic.height * .45;
  const r = angle * Math.PI / 180, c = Math.cos(r) * half, s = -Math.sin(r) * half, h = graphic.height * .7;
  return [graphic.from, graphic.to, a, b, [text[0] - c, text[1] - s - h], [text[0] + c, text[1] + s + h]];
}

/** The box a graphic covers, its stroke included. */
export function pcbGraphicBox(graphic: PcbGraphic): [number, number, number, number] {
  const pad = graphic.width / 2;
  const corners: Vec2[] = graphic.kind === 'line' || graphic.kind === 'polygon' ? graphic.points : graphic.kind === 'rect' ? [graphic.from, graphic.to] : graphic.kind === 'circle' ? [[graphic.center[0] - graphic.radius, graphic.center[1] - graphic.radius], [graphic.center[0] + graphic.radius, graphic.center[1] + graphic.radius]] : graphic.kind === 'dimension' ? dimensionCorners(graphic) : textCorners(graphic);
  const xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
}

/** The same graphic moved by `delta`, rounded to the micrometre. */
export function movePcbGraphic(graphic: PcbGraphic, [dx, dy]: Vec2): PcbGraphic {
  const at = ([x, y]: Vec2): Vec2 => [+(x + dx).toFixed(4), +(y + dy).toFixed(4)];
  switch (graphic.kind) {
    case 'line': case 'polygon': return { ...graphic, points: graphic.points.map(at) };
    case 'rect': return { ...graphic, from: at(graphic.from), to: at(graphic.to) };
    case 'circle': return { ...graphic, center: at(graphic.center) };
    case 'text': return { ...graphic, at: at(graphic.at) };
    case 'dimension': return { ...graphic, from: at(graphic.from), to: at(graphic.to) };
  }
}

/** What a graphic is, in a few words: "Text "GND"", "Mask opening 4 × 6 mm". */
export function describePcbGraphic(graphic: PcbGraphic): string {
  const [x0, y0, x1, y1] = pcbGraphicBox(graphic), size = `${+(x1 - x0).toFixed(2)} × ${+(y1 - y0).toFixed(2)} mm`;
  if (graphic.kind === 'text') return `Text “${graphic.text}”`;
  if (graphic.kind === 'dimension') return `Dimension ${dimensionLabel(dimensionGeometry(graphic).length)}`;
  if (isMaskLayer(graphic.layer)) return `Mask opening ${size}`;
  return `${{ line: 'Line', rect: 'Rectangle', circle: 'Circle', polygon: 'Polygon' }[graphic.kind]} ${size}`;
}

/**
 * Silkscreen too fine for a board house to print legibly, and graphics on a side the stack makes no silkscreen or mask
 * for (brief 156): they are kept, but nothing of them is made. Overlaps with copper are KiCad's DRC's to judge.
 */
export function pcbGraphicIssues(pcb: Pcb, boardId: string, boardName: string): Issue[] {
  const issues: Issue[] = [];
  const stack = pcb.graphics?.length ? pcbConfiguration(pcb).stackup.stack : undefined;
  for (const graphic of pcb.graphics ?? []) {
    // The fabrication drawing is never made: no side, no minima of print.
    if (isDrawingLayer(graphic.layer)) continue;
    const side = graphic.layer.startsWith('top') ? 'top' : 'bottom';
    if (stack && !(isMaskLayer(graphic.layer) ? stack.masks[side] : stack.silkscreen[side])) { issues.push({ severity: 'warning', code: 'pcb.graphic_unmade', boardId, board: ((box) => [+((box[0] + box[2]) / 2).toFixed(2), +((box[1] + box[3]) / 2).toFixed(2)] as Vec2)(pcbGraphicBox(graphic)), message: `${boardName}: ${graphic.id} is drawn on the ${side} ${isMaskLayer(graphic.layer) ? 'solder mask' : 'silkscreen'}, which this board's stack does not have — it will not be made. Give that side a ${isMaskLayer(graphic.layer) ? 'mask' : 'silkscreen'} in Board setup, or move it.` }); continue; }
    if (isMaskLayer(graphic.layer)) continue;
    const at = ((box) => [+((box[0] + box[2]) / 2).toFixed(2), +((box[1] + box[3]) / 2).toFixed(2)] as Vec2)(pcbGraphicBox(graphic));
    if (graphic.kind === 'text' && graphic.height < SILK_MIN_TEXT) issues.push({ severity: 'warning', code: 'pcb.silk_small', boardId, board: at, message: `${boardName}: silkscreen text “${graphic.text}” (${graphic.id}) is ${graphic.height} mm high; board houses print text of ${SILK_MIN_TEXT} mm and more legibly.` });
    const stroked = graphic.kind === 'line' || graphic.kind === 'text' || graphic.kind === 'dimension' || !graphic.filled;
    if (stroked && graphic.width < SILK_MIN_LINE) issues.push({ severity: 'warning', code: 'pcb.silk_thin', boardId, board: at, message: `${boardName}: silkscreen ${graphic.kind} ${graphic.id} is drawn ${graphic.width} mm wide; board houses print ${SILK_MIN_LINE} mm and wider.` });
  }
  return issues;
}
