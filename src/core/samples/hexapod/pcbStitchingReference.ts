import { pcbZoneFillSource } from '../../pcbZones';
import type { PcbStitching } from '../../pcbStitching';
import type { ModuleLookup, Project, Vec2 } from '../../types';
import reference from './pcbStitching.json';

/**
 * Where KiCad's fill and DRC let H1's stitching vias go, kept for the exact board and stitching it was made for, so
 * an unchanged sample builds without the native toolchain. `source` is the board before the vias were placed.
 */
export function h1ReferenceStitching(project: Project, lookup: ModuleLookup, stitching: PcbStitching): Vec2[] | null {
  return reference.source === pcbZoneFillSource(project, lookup) && JSON.stringify(reference.stitching) === JSON.stringify(stitching) ? structuredClone(reference.vias) as Vec2[] : null;
}
