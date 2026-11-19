import { useEffect } from 'react';
import { NO_SLICER, PRUSASLICER, type SlicerState } from '@core/slicing';
import { request, useApp } from '@/state/store';

const NOT_ASKED: SlicerState = { cores: { [PRUSASLICER.id]: NO_SLICER }, slices: [] };

/**
 * The slicers of this computer (brief 174): whether each is there — PrusaSlicer, and those the added add-ons bring — and
 * the parts sliced since the app started. The window asks once, the first time something shows it, and is told whenever it changes.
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
