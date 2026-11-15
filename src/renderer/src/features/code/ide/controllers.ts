import { useMemo } from 'react';
import { pinMapFileName } from '@core/pinmap';
import type { ModuleDef, PartInstance } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import type { SourceRef } from '../editor/sources';

export interface Controller {
  part: PartInstance;
  def: ModuleDef;
}

/** The programmable boards of the project, in the order of its parts. */
export function useControllers(): Controller[] {
  const parts = useApp((s) => s.project!.parts);
  const lookup = useLookup();
  return useMemo(() => {
    const list: Controller[] = [];
    for (const part of parts) {
      const def = lookup(part.moduleId);
      if (def?.programmable) list.push({ part, def });
    }
    return list;
  }, [parts, lookup]);
}

/** A controller's files as the place lists them: its own, then the pin map generated from the wiring. */
export function filesOf(c: Controller, firmware: { partId: string; path: string }[]): (SourceRef & { generated: boolean })[] {
  return [
    ...firmware.filter((f) => f.partId === c.part.id).map((f) => ({ partId: f.partId, path: f.path, generated: false })),
    { partId: c.part.id, path: pinMapFileName(c.def), generated: true },
  ];
}
