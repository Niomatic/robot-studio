import { useEffect, useMemo, useState } from 'react';
import type { Feature, SolidDerived, Topology } from '@core/solid';
import { client } from '@/state/api';

type PickGeometry = { derived: SolidDerived; topology: Topology };

/** Triangle indices are valid only against the mesh in this same snapshot. */
export function usePickGeometry(features: Feature[] | null, featureOwners = false) {
  const key = useMemo(() => features?.length ? JSON.stringify(features) : '', [features]);
  const [state, setState] = useState<{ key: string; featureOwners: boolean; geometry?: PickGeometry; error?: string }>();
  useEffect(() => {
    if (!key) return;
    let generation = 0;
    let timer: number | undefined;
    const unsubscribe = client.onStatus((connected) => {
      const current = ++generation;
      window.clearTimeout(timer);
      if (!connected) { setState(undefined); return; }
      const load = () => void client.call<PickGeometry>('solid.previewGeometry', { features: JSON.parse(key), featureOwners }).then(
        (geometry) => { if (current === generation) setState({ key, featureOwners, geometry }); },
        (error: Error) => { if (current === generation) setState({ key, featureOwners, error: error.message }); },
      );
      // Coalesce dimension edits. A tool waiting for a stock face or edge should load immediately.
      if (featureOwners) timer = window.setTimeout(load, 160);
      else load();
    });
    return () => { generation++; unsubscribe(); window.clearTimeout(timer); };
  }, [key, featureOwners]);
  return state?.key === key && state.featureOwners === featureOwners ? state : undefined;
}
