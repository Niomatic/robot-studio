import { expect, it } from 'vitest';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import { holeMuted, layerHidden, maskShown, muted, padMuted, showAllLayers, singleLayerOf, toggleLayer, viaMuted } from './layerView';

it('draws the current layer alone, the rest greyed, and gives each layer an eye (brief 163)', () => {
  expect(singleLayerOf(DEFAULT_PCB_VIEW)).toBeNull();
  const mask = singleLayerOf({ singleLayer: true, currentLayer: 'top-mask' });
  expect(mask).toBe('top-mask');
  expect(muted(mask, 'top')).toBe(true);
  expect(muted(mask, 'top-mask')).toBe(false);
  expect(muted(null, 'top')).toBe(false);
  expect(maskShown(mask)).toBe('top');
  // On a copper layer alone: its own lands and every plated pad and via, nothing of the other side.
  expect(padMuted('top', { drill: 0, side: 'top' })).toBe(false);
  expect(padMuted('top', { drill: 0, side: 'bottom' })).toBe(true);
  expect(padMuted('inner1', { drill: 1, side: 'top' })).toBe(false);
  expect(padMuted(mask, { drill: 1, side: 'top' })).toBe(true);
  expect([viaMuted('bottom'), viaMuted('top-silk'), viaMuted(null)]).toEqual([false, true, false]);
  // Every layer starts shown; an eye hides and shows it, the outline too.
  // The drill layer (brief 164) holds the holes: shown alone, they are not greyed; its eye is the view's holes.
  expect([holeMuted('drill'), holeMuted('top'), holeMuted(null)]).toEqual([false, true, false]);
  expect(toggleLayer(DEFAULT_PCB_VIEW, 'drill')).toEqual({ showHoles: false });
  for (const layer of ['top', 'top-silk', 'outline', 'drill'] as const) {
    expect(layerHidden(DEFAULT_PCB_VIEW, layer)).toBe(false);
    const hidden = { ...DEFAULT_PCB_VIEW, ...toggleLayer(DEFAULT_PCB_VIEW, layer) };
    expect(layerHidden(hidden, layer)).toBe(true);
    expect(layerHidden({ ...hidden, ...toggleLayer(hidden, layer) }, layer)).toBe(false);
    expect(layerHidden({ ...hidden, ...showAllLayers() }, layer)).toBe(false);
  }
});
