import { pcbConfiguration, type PcbCopperLayer } from '@core/pcbConfiguration';
import type { PcbPad, RatsLine } from '@core/pcb';
import type { PcbTrace, PcbVia, Project, Vec2 } from '@core/types';

/** What the PCB's Details panel shows and how its pictures are framed (brief 153) — pure, so it is tested alone. */

export type PcbDetailsTab = 'overview' | 'placement' | 'pads' | 'footprint' | 'size' | 'net' | 'stackup' | 'rules';
export type PcbDetailsKind = 'component' | 'track' | 'via' | 'board';

export const PCB_DETAILS_TABS: Record<PcbDetailsKind, PcbDetailsTab[]> = {
  component: ['overview', 'placement', 'pads', 'footprint'],
  track: ['overview', 'size', 'net'],
  via: ['overview', 'size', 'net'],
  board: ['overview', 'stackup', 'rules'],
};

/** The tab asked for, when this kind of thing has it; else its first. Going from a track to a via keeps "Size". */
export function pcbTabShown(kind: PcbDetailsKind, asked: PcbDetailsTab | null): PcbDetailsTab {
  const tabs = PCB_DETAILS_TABS[kind];
  return asked && tabs.includes(asked) ? asked : tabs[0];
}

export const trackLength = (trace: PcbTrace) => trace.points.slice(1).reduce((sum, end, i) => sum + Math.hypot(end[0] - trace.points[i][0], end[1] - trace.points[i][1]), 0);

/** Everything of one net on this board: its pads, its copper and what of it is still open. */
export function netCopper(project: Project, pads: PcbPad[], rats: RatsLine[], netId: string) {
  const traces = project.pcb.traces.filter((trace) => trace.netId === netId);
  const layers = [...new Set(traces.map((trace) => trace.layer))] as PcbCopperLayer[];
  return {
    pads: pads.filter((pad) => pad.netId === netId),
    traces: traces.length,
    length: traces.reduce((sum, trace) => sum + trackLength(trace), 0),
    vias: project.pcb.vias.filter((via) => via.netId === netId).length,
    layers,
    open: rats.filter((rat) => rat.netId === netId).length,
  };
}

/** The copper layers of a via's stack, top to bottom, at their depth: what its section is drawn from. */
export function stackLayers(project: Project): { layer: PcbCopperLayer; z: number }[] {
  const { stackup, copperLayers } = pcbConfiguration(project.pcb);
  const copper = stackup.copperThickness ?? .035, gap = (stackup.thickness - copperLayers.length * copper) / Math.max(1, copperLayers.length - 1);
  return copperLayers.map((layer, i) => ({ layer, z: i * (gap + copper) }));
}

export interface Box { x0: number; y0: number; x1: number; y1: number }
export function boxOf(points: Vec2[]): Box {
  return points.reduce((box, [x, y]) => ({ x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
}

/** Board millimetres into a picture `width` × `height` pixels with `margin` round it: the scale and the shift. */
export function fitBox(box: Box, width: number, height: number, margin: number) {
  const w = Math.max(box.x1 - box.x0, 1e-3), h = Math.max(box.y1 - box.y0, 1e-3);
  const s = Math.min((width - 2 * margin) / w, (height - 2 * margin) / h);
  return { s, tx: (width - w * s) / 2 - box.x0 * s, ty: (height - h * s) / 2 - box.y0 * s };
}

/**
 * Where a track's width stands among its net's limits, on a scale from 0 to `top`: the allowed stretch, the
 * preferred width and this one, each as a share. Without a class there is no upper limit worth drawing.
 */
export function widthScale(width: number, rules: { minWidth: number; maxWidth: number; trackWidth: number; classId?: string }) {
  const top = Math.max(width * 1.4, rules.trackWidth * 1.6, rules.minWidth * 1.6, rules.classId ? rules.maxWidth * 1.15 : 0), at = (value: number) => Math.min(1, Math.max(0, value / top));
  return { top, min: at(rules.minWidth), max: rules.classId ? at(rules.maxWidth) : 1, preferred: at(rules.trackWidth), value: at(width), within: width >= rules.minWidth - 1e-9 && (!rules.classId || width <= rules.maxWidth + 1e-9) };
}

/** A via's copper ring: what is left of its land round the hole. */
export const annularRing = (via: Pick<PcbVia, 'diameter' | 'drill'>) => (via.diameter - via.drill) / 2;
