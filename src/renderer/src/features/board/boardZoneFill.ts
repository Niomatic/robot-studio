import { pcbZoneFillStatus, pouredPcbZoneFill, type PcbZoneFill } from '@core/pcbZones';
import type { ModuleLookup, Project } from '@core/types';

/**
 * The regions' copper as the board has it (brief 158): the current fill, or the last one while the regions are out of
 * date — shown as such. A missing library definition invalidates displayed copper without taking down the editor.
 */
export function boardZoneFillDisplay(project: Project, lookup: ModuleLookup, boardId: string): { status: 'unfilled' | 'stale' | 'current'; fill: PcbZoneFill | null; error?: string } {
  try {
    const status = pcbZoneFillStatus(project, lookup, boardId);
    return { status, fill: status === 'unfilled' ? null : pouredPcbZoneFill(project, lookup, boardId) };
  } catch (cause) { return { status: 'stale', fill: null, error: cause instanceof Error ? cause.message : String(cause) }; }
}
