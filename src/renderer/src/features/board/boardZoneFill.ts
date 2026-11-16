import { boardLayout } from '@core/boards';
import { pcbZoneFillStatus, type PcbZoneFill } from '@core/pcbZones';
import type { ModuleLookup, Project } from '@core/types';

/** A missing library definition invalidates displayed copper without taking down the editor. */
export function boardZoneFillDisplay(project: Project, lookup: ModuleLookup, boardId: string): { status: 'unfilled' | 'stale' | 'current'; fill: PcbZoneFill | null; error?: string } {
  try {
    const status = pcbZoneFillStatus(project, lookup, boardId);
    return { status, fill: status === 'current' ? boardLayout(project, boardId).zoneFill! : null };
  } catch (cause) { return { status: 'stale', fill: null, error: cause instanceof Error ? cause.message : String(cause) }; }
}
