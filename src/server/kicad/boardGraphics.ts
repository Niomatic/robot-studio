import { createHash } from 'node:crypto';
import { dimensionGeometry, dimensionLabel, graphicSide, pcbMask, type PcbGraphic } from '@core/pcbGraphics';
import type { Pcb, Vec2 } from '@core/types';
import { nativeRuleAreas } from './scopedRules';

const LAYERS = { 'top-silk': 'F.SilkS', 'bottom-silk': 'B.SilkS', 'top-mask': 'F.Mask', 'bottom-mask': 'B.Mask', drawing: 'Dwgs.User' } as const;
/** KiCad's dimension units: inches 0, mils 1, millimetres 2. */
const DIMENSION_UNITS = { in: 0, mil: 1, mm: 2 } as const;
const number = (value: number) => String(+value.toFixed(6));
const quote = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
/** The same id gives the same KiCad item, so a finding of KiCad's DRC names the graphic it is about. */
export const graphicUuid = (id: string): string => {
  const h = createHash('sha1').update('robot-studio:board-graphic:' + id).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${(8 + parseInt(h[16], 16) % 4).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/**
 * One graphic as KiCad 10 saves it (checked against a board pcbnew wrote: gr_line, gr_rect, gr_circle, gr_poly, gr_text,
 * dimension). KiCad works a dimension's value and where it is written out again when it loads the board.
 */
export function nativeGraphic(graphic: PcbGraphic, origin: { x: number; y: number }, units: 'mm' | 'mil' | 'in' = 'mm'): string[] {
  const xy = ([x, y]: Vec2) => `${number(origin.x + x)} ${number(origin.y + y)}`;
  const layer = `(layer ${quote(LAYERS[graphic.layer])})`;
  const stroke = `(stroke (width ${number(graphic.width)}) (type default))`;
  const tail = (suffix = '') => `${stroke}${suffix} ${layer} (uuid ${quote(graphicUuid(graphic.id))})`;
  switch (graphic.kind) {
    // An open line is its segments; KiCad has no open polyline on a board.
    case 'line': return graphic.points.slice(1).map((point, i) => `(gr_line (start ${xy(graphic.points[i])}) (end ${xy(point)}) ${stroke} ${layer} (uuid ${quote(graphicUuid(`${graphic.id}:${i}`))}))`);
    case 'rect': return [`(gr_rect (start ${xy(graphic.from)}) (end ${xy(graphic.to)}) ${tail(` (fill ${graphic.filled ? 'yes' : 'no'})`)})`];
    case 'circle': return [`(gr_circle (center ${xy(graphic.center)}) (end ${xy([graphic.center[0] + graphic.radius, graphic.center[1]])}) ${tail(` (fill ${graphic.filled ? 'yes' : 'no'})`)})`];
    case 'polygon': return [`(gr_poly (pts ${graphic.points.map((point) => `(xy ${xy(point)})`).join(' ')}) ${tail(` (fill ${graphic.filled ? 'yes' : 'no'})`)})`];
    case 'dimension': {
      // KiCad's height is the offset with the opposite sign: negative stands left of start → end, as the board is seen.
      // No suppress_zeroes: the parser our native paths read boards with does not know it (and KiCad 10 refuses the older
      // suppress_zeros). The precision is the decimals the value needs, so KiCad writes what the window does.
      const { text, length } = dimensionGeometry(graphic), label = dimensionLabel(length, units).split(' ')[0], precision = label.includes('.') ? label.split('.')[1].length : 0;
      return [`(dimension (type aligned) ${layer} (uuid ${quote(graphicUuid(graphic.id))}) (pts (xy ${xy(graphic.from)}) (xy ${xy(graphic.to)})) (height ${number(-graphic.offset)}) (format (prefix "") (suffix "") (units ${DIMENSION_UNITS[units]}) (units_format 1) (precision ${precision})) (style (thickness ${number(graphic.width)}) (arrow_length 1.27) (text_position_mode 0) (arrow_direction outward) (extension_height 0.58642) (extension_offset 0.5) (keep_text_aligned yes)) (gr_text "" (at ${xy(text)} 0) ${layer} (uuid ${quote(graphicUuid(`${graphic.id}:text`))}) (effects (font (size ${number(graphic.height)} ${number(graphic.height)}) (thickness ${number(graphic.width)})))))`];
    }
    case 'text': return [`(gr_text ${quote(graphic.text)} (at ${xy(graphic.at)} ${number(graphic.rotation)}) ${layer} (uuid ${quote(graphicUuid(graphic.id))}) (effects (font (size ${number(graphic.height)} ${number(graphic.height)}) (thickness ${number(graphic.width)}))${graphicSide(graphic.layer) === 'bottom' ? ' (justify mirror)' : graphic.justify === 'left' ? ' (justify left)' : ''}))`];
  }
}

/** Removes every `(token …)` list from a stretch of a KiCad file, nested lists included. */
function without(text: string, token: string): string {
  let at: number;
  while ((at = text.indexOf(`(${token}`)) >= 0 && /[\s)]/.test(text[at + token.length + 1] ?? '')) {
    let depth = 0, end = at;
    for (; end < text.length; end++) { if (text[end] === '(') depth++; else if (text[end] === ')' && --depth === 0) break; }
    text = text.slice(0, at) + text.slice(end + 1);
  }
  return text;
}

/**
 * The board's silkscreen and mask openings, and how its mask meets pads and vias, written into a KiCad board: the
 * graphics before the board's end, the mask settings at the head of its setup in KiCad 10's own words.
 */
export function withNativeArtwork(text: string, pcb: Pcb, origin: { x: number; y: number }): string {
  // Mask settings are written only when the board has its own; KiCad's defaults are the same values.
  if (pcb.mask) {
    const mask = pcbMask(pcb), setup = text.indexOf('(setup');
    if (setup < 0) throw new Error('The native board has no setup to take its solder mask settings.');
    let depth = 0, end = setup;
    for (; end < text.length; end++) { if (text[end] === '(') depth++; else if (text[end] === ')' && --depth === 0) break; }
    const body = ['pad_to_mask_clearance', 'solder_mask_min_width', 'tenting'].reduce(without, text.slice(setup + '(setup'.length, end));
    const yes = mask.tentVias ? 'yes' : 'no';
    const settings = [`(pad_to_mask_clearance ${number(mask.expansion)})`, `(solder_mask_min_width ${number(mask.minWeb)})`, `(tenting (front ${yes}) (back ${yes}))`].map((row) => '\n\t\t' + row).join('');
    text = text.slice(0, setup) + '(setup' + settings + body + text.slice(end);
  }
  // Area rules' areas (brief 159) go in with the graphics: KiCad's rules find them by name.
  const graphics = [...(pcb.graphics ?? []).flatMap((graphic) => nativeGraphic(graphic, origin, pcb.units)), ...nativeRuleAreas(pcb, origin)];
  if (!graphics.length) return text;
  const close = text.lastIndexOf(')');
  return text.slice(0, close).replace(/\s*$/, '\n') + graphics.map((row) => `\t${row}\n`).join('') + text.slice(close);
}

/** Whether a board's silkscreen and mask need KiCad to be plotted: the local Gerber writer has no openings or board text. */
export const needsNativeArtwork = (pcb: Pcb): boolean => !!(pcb.graphics?.length || pcb.mask || pcb.outline || pcb.padOverrides || pcb.scopedRules?.some((rule) => rule.scope.kind === 'area' && !rule.disabled));
