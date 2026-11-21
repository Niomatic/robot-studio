import { describe, expect, it } from 'vitest';
import { type Feature } from '@core/solid';
import { adjustAtPlacement, placeOnFace, type Placement } from './featurePlacement';
import { partEdits, previewEdits } from '../draftHistory';
import { resetProfile, runEditorHistory, useSketchHistory } from '../profileHistory';

describe('placing and accepting a modeling preview', () => {
  const anchor: Placement = { point: [2, -4, 8], normal: [0, 0, 1] };
  it('sizes a box from its picked face, reverses it into the stock for a cut, and respects explicit coordinates', () => {
    const box: Feature = { op: 'box', size: [8, 6, 4], center: [2, -4, 10] };
    expect(adjustAtPlacement(box, { ...box, size: [9, 6, 6] }, anchor)).toMatchObject({ center: [2, -4, 11] });
    expect(adjustAtPlacement(box, { ...box, mode: 'cut' }, anchor)).toMatchObject({ center: [2, -4, 6] });
    expect(adjustAtPlacement(box, { ...box, center: [0, 3, 2] }, anchor)).toMatchObject({ center: [0, 3, 2] });
  });
  it('points a cylindrical cutter into an oblique face using the selected base point', () => {
    const placed = placeOnFace({ op: 'cylinder', mode: 'cut', radius: 2, height: 5 }, [5, 1, 2], [0, 3, 4]);
    expect(placed).toMatchObject({ base: [5, 1, 2], axis: [0, -.6, -.8] });
    expect(placeOnFace({ op: 'box', size: [4, 10, 6] }, [5, 1, 2], [0, 3, 4])).toMatchObject({ center: [5, 6, 5] });
  });
  it('keeps preview undo above the waiting sketch and leaves the part untouched when canceled', () => {
    const feature: Feature = { op: 'extrude', sketch: { type: 'rect', width: 12, height: 8 }, height: 6 };
    resetProfile({ value: feature.sketch, stage: 'ready', tool: null, plane: 'XY', owner: null, sourceKey: 'saved', points: [] });
    try {
      previewEdits.reset(feature);
      previewEdits.set({ ...feature, height: 10 });
      runEditorHistory('undo', () => { throw new Error('Project undo should not run in a preview'); });
      expect(previewEdits.useHistory.getState().current).toEqual(feature);
      expect(useSketchHistory.getState().session?.stage).toBe('ready');
      expect(partEdits.useHistory.getState().current).toBeNull();
    } finally { previewEdits.reset(null); resetProfile(null); }
  });
});
