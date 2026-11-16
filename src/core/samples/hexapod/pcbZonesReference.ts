import { pcbZoneFillSource, type PcbZoneFill } from '../../pcbZones';
import type { ModuleLookup, Project } from '../../types';
import reference from './pcbZonesFill.json';

/** Verified native design data keeps an unchanged sample usable without optional toolchains. */
export function h1ReferenceZoneFill(project: Project, lookup: ModuleLookup): PcbZoneFill | null {
  return reference.source === pcbZoneFillSource(project, lookup) ? structuredClone(reference) as unknown as PcbZoneFill : null;
}
