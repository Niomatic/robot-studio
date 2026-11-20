import { useMemo } from 'react';
import { generatedNames } from '@core/codegen/names';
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

/** A controller's files as the place lists them: its own, then the files generated from the design (pin map, robot model, motions). */
export function filesOf(c: Controller, firmware: { partId: string; path: string }[]): (SourceRef & { generated: boolean; from?: string; what?: string })[] {
  return [
    ...firmware.filter((f) => f.partId === c.part.id).map((f) => ({ partId: f.partId, path: f.path, generated: false })),
    ...generatedNames(c.def).filter((g) => !firmware.some((f) => f.partId === c.part.id && f.path === g.path)).map((g) => ({ partId: c.part.id, path: g.path, generated: true, from: g.from, what: g.what })),
  ];
}
