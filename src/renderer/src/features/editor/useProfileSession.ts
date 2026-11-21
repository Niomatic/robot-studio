import { useLayoutEffect } from 'react';
import type { Feature, PlaneName, Sketch } from '@core/solid';
import { hasProfile, type ProfileOperation } from './profileFeature';
import { resetProfile, stepProfileHistory, updateProfile, useSketchHistory } from './profileHistory';

/** A cancelled sketch, including a redraw of an existing feature, never changes the solid. */
export function useProfileSession() {
  const session = useSketchHistory((s) => s.session);
  useLayoutEffect(() => () => resetProfile(null), []);

  function begin(sourceKey: string, plane: PlaneName, tool: Sketch['type'], intent?: ProfileOperation) {
    resetProfile({ stage: 'drawing', owner: null, value: null, points: [], tool, plane, sourceKey, intent });
  }

  function edit(sourceKey: string, feature: Feature | undefined, index: number | null) {
    if (session?.stage === 'ready' && session.value) {
      resetProfile({ ...session, stage: 'drawing', tool: null, points: [], previous: { plane: session.plane, value: session.value } });
    } else if (hasProfile(feature) && index !== null) {
      resetProfile({ stage: 'drawing', owner: index, value: feature.sketch, points: [], tool: null, plane: feature.op === 'revolve' ? 'XZ' : feature.plane ?? 'XY', sourceKey });
    }
  }

  function cancel() {
    if (session?.stage === 'drawing' && session.previous) {
      resetProfile({ ...session, ...session.previous, points: [], previous: undefined, stage: 'ready', tool: null });
    } else resetProfile(null);
  }

  return { session, begin, edit, update: updateProfile, cancel, undo: () => stepProfileHistory('undo'), clear: () => resetProfile(null) };
}
