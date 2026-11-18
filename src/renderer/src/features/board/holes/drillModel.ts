import { padPosition, type PcbPad } from '@core/pcb';
import type { PcbMountingHole } from '@core/pcbConfiguration';
import { resolvedFootprint } from '@core/pcbFootprint';
import type { ModuleLookup, Project, Vec2 } from '@core/types';

/**
 * What is drilled through a board (brief 164), pure: vias and the holes of plated pads, both plated; the board's mounting
 * holes and the holes of its modules, not plated. The drill layer draws them, its panel tables them by size.
 */
export type DrillKind = 'via' | 'pad' | 'mounting' | 'module';
export interface DrillHole { id: string; at: Vec2; diameter: number; plated: boolean; kind: DrillKind }
export interface DrillRow { diameter: number; plated: boolean; count: number; kinds: DrillKind[] }

export function drillHoles(project: Project, lookup: ModuleLookup, pads: PcbPad[], mounting: PcbMountingHole[]): DrillHole[] {
  const pcb = project.pcb;
  const modules = project.parts.flatMap((part) => {
    const placement = pcb.placements[part.id], def = placement && lookup(part.moduleId);
    return def ? resolvedFootprint(def).holes.map((hole): DrillHole => ({ id: `${part.id}.${hole.id}`, at: padPosition(placement, hole.at), diameter: hole.diameter, plated: false, kind: 'module' })) : [];
  });
  return [
    ...pcb.vias.map((via): DrillHole => ({ id: via.id, at: via.at, diameter: via.drill, plated: true, kind: 'via' })),
    ...pads.filter((pad) => pad.drill > 0).map((pad): DrillHole => ({ id: pad.key, at: [pad.x, pad.y], diameter: pad.drill, plated: true, kind: 'pad' })),
    ...mounting.map((hole): DrillHole => ({ id: hole.id, at: hole.at, diameter: hole.diameter, plated: false, kind: 'mounting' })),
    ...modules,
  ];
}

/** The drill table: one row per size and plating, smallest first, plated before not plated, as a drill report lists them. */
export function drillTable(holes: DrillHole[]): DrillRow[] {
  const rows = new Map<string, DrillRow>();
  for (const hole of holes) {
    const diameter = +hole.diameter.toFixed(3), key = `${diameter}|${hole.plated}`, row = rows.get(key) ?? { diameter, plated: hole.plated, count: 0, kinds: [] };
    row.count++;
    if (!row.kinds.includes(hole.kind)) row.kinds.push(hole.kind);
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => a.diameter - b.diameter || Number(b.plated) - Number(a.plated));
}

/** The board's mounting holes with one of them moved: what `pcb.configure` is given. */
export const moveMountingHole = (holes: PcbMountingHole[], id: string, at: Vec2): PcbMountingHole[] => holes.map((hole) => hole.id === id ? { ...hole, at: [+at[0].toFixed(4), +at[1].toFixed(4)] } : hole);

export const DRILL_KIND_NAME: Record<DrillKind, string> = { via: 'vias', pad: 'pin holes', mounting: 'mounting holes', module: 'module holes' };
