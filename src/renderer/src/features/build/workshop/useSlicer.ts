import { useEffect } from 'react';
import type { SlicerState } from '@core/slicing';
import { request, useApp } from '@/state/store';

const NOT_ASKED: SlicerState = { status: { available: false, installable: null, installing: false }, slices: [] };

/**
 * The slicer of this computer (brief 174): whether PrusaSlicer is there, and the parts sliced since the app
 * started. The window asks once, the first time something shows it, and is told whenever it changes.
 */
export function useSlicer(): SlicerState & { known: boolean } {
  const slicer = useApp((s) => s.slicer);
  useEffect(() => {
    if (slicer) return;
    void request<SlicerState>('slicer.get').then((got) => {
      if (got && !useApp.getState().slicer) useApp.setState({ slicer: got });
    });
  }, [slicer]);
  return { ...(slicer ?? NOT_ASKED), known: slicer !== null };
}
