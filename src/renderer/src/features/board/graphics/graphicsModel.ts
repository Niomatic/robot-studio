import { isDrawingLayer, isMaskLayer, SILK_MIN_LINE, type PcbGraphic, type PcbGraphicKind, type PcbGraphicLayer } from '@core/pcbGraphics';
import type { Pcb, Vec2 } from '@core/types';

/** Altium's names for the layers, short enough for the layer strip. */
export const GRAPHIC_LAYER_SHORT: Record<PcbGraphicLayer, string> = { 'top-silk': 'Top silk', 'bottom-silk': 'Bottom silk', 'top-mask': 'Top mask', 'bottom-mask': 'Bottom mask', drawing: 'Drawing' };
export const graphicLayerColor = (layer: PcbGraphicLayer): string => `var(--pcb-${layer})`;
export const GRAPHIC_KIND_NAME: Record<PcbGraphicKind, string> = { text: 'Text', line: 'Line', rect: 'Rectangle', circle: 'Circle', polygon: 'Polygon', dimension: 'Dimension' };

/** What to do next while drawing, in a line. */
export function drawingHint(kind: PcbGraphicKind, points: number): string {
  switch (kind) {
    case 'text': return 'Click where the text goes';
    case 'rect': return points ? 'Click the opposite corner' : 'Click a corner';
    case 'circle': return points ? 'Click a point on its edge' : 'Click its centre';
    case 'line': return points < 2 ? 'Click where the line starts and bends' : 'Click to bend · Enter or double-click to finish';
    case 'polygon': return points < 3 ? 'Click its corners' : 'Click more corners · Enter, double-click or the first corner closes it';
    case 'dimension': return points === 0 ? 'Click the first point it measures' : points === 1 ? 'Click the second point' : 'Click where its line stands';
  }
}

/** The next free id of a kind: TEXT1, MASK1, SILK1 … */
export function nextGraphicId(pcb: Pcb, kind: PcbGraphicKind, layer: PcbGraphicLayer): string {
  const prefix = kind === 'dimension' ? 'DIM' : kind === 'text' ? (isDrawingLayer(layer) ? 'NOTE' : 'TEXT') : isMaskLayer(layer) ? 'MASK' : isDrawingLayer(layer) ? 'DWG' : 'SILK', used = new Set((pcb.graphics ?? []).map((item) => item.id));
  let index = 1; while (used.has(prefix + index)) index++;
  return prefix + index;
}

/** How many clicks finish a shape by themselves; a line or a polygon is finished by Enter. */
export const CLICKS_TO_FINISH: Record<PcbGraphicKind, number | null> = { text: 1, rect: 2, circle: 2, line: null, polygon: null, dimension: 3 };

/**
 * The graphic a tool makes of the points clicked so far and the pointer: what is drawn as a preview, and what is
 * stored once it is complete. Null while there is not enough to show.
 */
export function draftGraphic(id: string, kind: PcbGraphicKind, layer: PcbGraphicLayer, points: Vec2[], cursor: Vec2 | null, text: { text: string; height: number }): PcbGraphic | null {
  const all = cursor ? [...points, cursor] : points, filled = isMaskLayer(layer), width = filled ? 0 : SILK_MIN_LINE;
  switch (kind) {
    case 'text': return all[0] ? { id, layer, kind, at: all[0], text: text.text || 'TEXT', height: text.height, rotation: 0, width: Math.max(.1, +(text.height * .15).toFixed(3)) } : null;
    case 'rect': return all.length >= 2 ? { id, layer, kind, from: all[0], to: all[1], filled, width } : null;
    case 'circle': return all.length >= 2 ? { id, layer, kind, center: all[0], radius: +Math.max(.05, Math.hypot(all[1][0] - all[0][0], all[1][1] - all[0][1])).toFixed(3), filled, width } : null;
    case 'line': return all.length >= 2 ? { id, layer, kind, points: all, width: filled ? .5 : SILK_MIN_LINE } : null;
    case 'polygon': return all.length >= 3 ? { id, layer, kind, points: all, filled, width } : all.length === 2 ? { id, layer, kind: 'line', points: all, width: .05 } : null;
    case 'dimension': {
      if (all.length < 2 || Math.hypot(all[1][0] - all[0][0], all[1][1] - all[0][1]) < .1) return null;
      // The third point says where the dimension line stands: its distance to the left of start → end.
      const [a, b] = all, length = Math.hypot(b[0] - a[0], b[1] - a[1]), at = all[2];
      const offset = at ? +(((b[1] - a[1]) * (at[0] - a[0]) - (b[0] - a[0]) * (at[1] - a[1])) / length).toFixed(2) : 0;
      return { id, layer, kind, from: a, to: b, offset, height: text.height, width: .15 };
    }
  }
}

/** The point a graphic is placed by: what its position fields show, and what moves when they change. */
export function graphicAnchor(graphic: PcbGraphic): Vec2 {
  switch (graphic.kind) {
    case 'text': return graphic.at;
    case 'circle': return graphic.center;
    case 'rect': return graphic.from;
    case 'line': case 'polygon': return graphic.points[0];
    case 'dimension': return graphic.from;
  }
}
