import { useEffect, useMemo, useState } from 'react';
import { partWorldBounds, unionBounds } from '@core/geometry';
import type { Bounds, ModuleLookup, PartInstance } from '@core/types';
import { useApp } from '@/state/store';

const NO_IDS: ReadonlySet<string> = new Set();

export function usePartsReveal(active: boolean, parts: ReadonlyMap<string, PartInstance>, inFocus: ReadonlySet<string> | null, lookup: ModuleLookup, fit: (bounds: Bounds | null) => void): ReadonlySet<string> {
  const action = useApp((s) => s.robotFromParts);
  const selection = useApp((s) => s.selection);
  const filePath = useApp((s) => s.filePath);
  const [last, setLast] = useState<{ filePath: string; ids: string[] } | null>(null);
  const showing = !!last && active && last.filePath === filePath && last.ids.length === selection.length && last.ids.every((id, index) => id === selection[index]);
  useEffect(() => { if (last && !showing) setLast(null); }, [last, showing]);

  useEffect(() => {
    if (!active || action?.kind !== 'show') return;
    const ids = action.ids.filter((id) => parts.has(id));
    const state = useApp.getState();
    if (inFocus && ids.some((id) => !inFocus.has(id))) {
      state.setFocusAssembly(null);
      return;
    }
    useApp.setState({ robotFromParts: null });
    if (!ids.length) return;
    state.setDetails(false);
    state.select(ids);
    setLast({ filePath, ids });
    const bounds = unionBounds(ids.flatMap((id) => {
      const part = parts.get(id)!;
      const def = lookup(part.moduleId);
      return def ? [partWorldBounds(def, part)] : [];
    }));
    fit(bounds);
  }, [active, action, parts, inFocus, lookup, filePath, fit]);

  return useMemo(() => showing ? new Set(last.ids) : NO_IDS, [showing, last]);
}
