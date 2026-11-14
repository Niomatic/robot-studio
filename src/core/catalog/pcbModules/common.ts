import type { Geometry, MechPort, PinDef, Vec2 } from '../../types';
import type { PcbFootprintHole, PcbFootprintPad } from '../../pcbFootprint';
import { box, COLOR, extrude, rectPoints, SEAT } from '../helpers';

export const MODULE_GAP = 12;
export const round = (value: number) => Math.round(value * 1000000) / 1000000;
export const carrierPad = (number: string, pinId: string, at: Vec2, first = false): PcbFootprintPad => ({ number, pinId, at, size: [1.8, 1.8], drill: 1.02, shape: first ? 'rect' : 'circle' });
export const courtyard = (width: number, height: number, margin = .5): Vec2[] => [[-width / 2 - margin, -height / 2 - margin], [width / 2 + margin, -height / 2 - margin], [width / 2 + margin, height / 2 + margin], [-width / 2 - margin, height / 2 + margin]];
export function commonPins(physical: PinDef[]): PinDef[] { const seen = new Set<string>(); return physical.filter((pin) => { if (seen.has(pin.id)) return false; seen.add(pin.id); return true; }); }
export function mountingPorts(holes: PcbFootprintHole[]): MechPort[] { return [SEAT, ...holes.map((hole): MechPort => ({ id: hole.id, kind: 'hole', position: [...hole.at, 0], axis: [0, 0, -1], diameter: hole.diameter }))]; }

/** Sourced substrate/holes and selected mating headers; component interiors are not invented. */
export function moduleSubstrate(width: number, height: number, pads: PcbFootprintPad[], holes: PcbFootprintHole[], color = COLOR.pcbGreen, thickness = 1.6, radius = 0): Geometry {
  return { primitives: [extrude(rectPoints(width, height, radius), thickness, [0, 0, thickness / 2], color, 'pcb', { circles: [...pads.map((pad): [number, number, number] => [...pad.at, pad.drill / 2]), ...holes.map((hole): [number, number, number] => [...hole.at, hole.diameter / 2])] }), ...pads.flatMap((pad) => [box([2.54, 2.54, 2.54], [...pad.at, -1.27], COLOR.black, 'plastic'), box([.635, .635, 10.92], [...pad.at, -2.92], COLOR.gold, 'metal')])] };
}
