import type { Geometry, MechPort, PinDef, Vec2 } from '../../types';
import type { PcbFootprintHole, PcbFootprintPad, PcbSilkMark } from '../../pcbFootprint';
import { box, COLOR, extrude, rectPoints, SEAT } from '../helpers';

export const MODULE_GAP = 12;
export const round = (value: number) => Math.round(value * 1000000) / 1000000;
export const carrierPad = (number: string, pinId: string, at: Vec2, first = false): PcbFootprintPad => ({ number, pinId, at, size: [1.8, 1.8], drill: 1.02, shape: first ? 'rect' : 'circle' });
export const courtyard = (width: number, height: number, margin = .5): Vec2[] => [[-width / 2 - margin, -height / 2 - margin], [width / 2 + margin, -height / 2 - margin], [width / 2 + margin, height / 2 + margin], [-width / 2 - margin, height / 2 + margin]];
export function commonPins(physical: PinDef[]): PinDef[] { const seen = new Set<string>(); return physical.filter((pin) => { if (seen.has(pin.id)) return false; seen.add(pin.id); return true; }); }
export function mountingPorts(holes: PcbFootprintHole[]): MechPort[] { return [SEAT, ...holes.map((hole): MechPort => ({ id: hole.id, kind: 'hole', position: [...hole.at, 0], axis: [0, 0, -1], diameter: hole.diameter }))]; }

/**
 * The carrier's silkscreen for a module (brief 168), as a board designer draws it: the module's board edge where it sits — its
 * corners rounded as the module's are —, a box round each header, pin 1 and the pins' names as the module prints them. Every
 * line and text stays 0.37 mm off copper (0.2 mm after its own width), so KiCad finds no silkscreen on a pad.
 */
const GAP = .37;
export function boardOutline(width: number, height: number, radius = 0): Vec2[] {
  const w = width / 2, h = height / 2, r = Math.min(radius, w, h);
  if (!r) return [[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]];
  const arc = (cx: number, cy: number, from: number): Vec2[] => Array.from({ length: 7 }, (_, k) => { const a = (from + k * 15) * Math.PI / 180; return [round(cx + r * Math.cos(a)), round(cy + r * Math.sin(a))]; });
  const ring = [...arc(w - r, -h + r, 270), ...arc(w - r, h - r, 0), ...arc(-w + r, h - r, 90), ...arc(-w + r, -h + r, 180)];
  return [...ring, ring[0]];
}
/** A box round a row (or rows) of header pads. */
export function headerBox(pads: PcbFootprintPad[]): Vec2[] {
  const x0 = Math.min(...pads.map((pad) => pad.at[0] - pad.size[0] / 2)) - GAP, x1 = Math.max(...pads.map((pad) => pad.at[0] + pad.size[0] / 2)) + GAP;
  const y0 = Math.min(...pads.map((pad) => pad.at[1] - pad.size[1] / 2)) - GAP, y1 = Math.max(...pads.map((pad) => pad.at[1] + pad.size[1] / 2)) + GAP;
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => [round(x), round(y)]);
}
/** A filled triangle, its tip at `tip`, pointing `toward` the pad it marks: pin 1. */
export function pinOne(tip: Vec2, toward: 'left' | 'right' | 'up' | 'down', size = .8): PcbSilkMark {
  const [x, y] = tip, d = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[toward], back: Vec2 = [x - d[0] * size, y - d[1] * size], half = size * .55;
  return { kind: 'fill', points: [tip, [round(back[0] - d[1] * half), round(back[1] + d[0] * half)], [round(back[0] + d[1] * half), round(back[1] - d[0] * half)]] };
}
/** The names printed beside pads, one each, `beside` saying where for each pad. */
export const padLabels = (pads: PcbFootprintPad[], labels: string[], beside: (pad: PcbFootprintPad) => Vec2, align: 'left' | 'right' | 'center', rotation = 0, size = .8): PcbSilkMark[] =>
  pads.map((pad, i) => ({ kind: 'text', text: labels[i], at: beside(pad), size, align, ...(rotation ? { rotation } : {}) }));
/** How far from a pad's centre a label starts beside it: past its copper and the gap. */
export const labelOffset = (pad: PcbFootprintPad): number => round(pad.size[0] / 2 + GAP + .1);

/** Sourced substrate/holes and selected mating headers; component interiors are not invented. */
export function moduleSubstrate(width: number, height: number, pads: PcbFootprintPad[], holes: PcbFootprintHole[], color = COLOR.pcbGreen, thickness = 1.6, radius = 0): Geometry {
  return { primitives: [extrude(rectPoints(width, height, radius), thickness, [0, 0, thickness / 2], color, 'pcb', { circles: [...pads.map((pad): [number, number, number] => [...pad.at, pad.drill / 2]), ...holes.map((hole): [number, number, number] => [...hole.at, hole.diameter / 2])] }), ...pads.flatMap((pad) => [box([2.54, 2.54, 2.54], [...pad.at, -1.27], COLOR.black, 'plastic'), box([.635, .635, 10.92], [...pad.at, -2.92], COLOR.gold, 'metal')])] };
}
