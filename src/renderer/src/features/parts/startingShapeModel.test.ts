import { describe, expect, it } from 'vitest';
import { TEMPLATES, buildTemplateModule } from '@core/templates';
import { findStartingShapes } from './startingShapeModel';

describe('Starting Shape', () => {
  it('searches templates by name, description, family and ID across the same catalog that makes parts', () => {
    expect(findStartingShapes(' ', 'all')).toEqual(TEMPLATES);
    expect(findStartingShapes('  NEMA 17   MOUNT  ', 'all').map(({ id }) => id)).toEqual(['nema17_mount']);
    expect(findStartingShapes('slotted_plate', 'all').map(({ id }) => id)).toEqual(['slotted_plate']);
    expect(findStartingShapes('laser adjustment', 'profiles').map(({ id }) => id)).toEqual(['slotted_plate']);
    expect(findStartingShapes('stock', 'stock').map(({ id }) => id)).toEqual(['stock_block']);
    expect(findStartingShapes('NEMA 17', 'round')).toEqual([]);
  });

  it('builds editable solids from the new starters and rules out a slot that cannot fit the sheet', () => {
    expect(buildTemplateModule({ template: 'stock_block', params: { height: 20 } }).solid?.features).toEqual([
      { op: 'box', size: [60, 40, 20], center: [0, 0, 10] },
    ]);
    const slot = buildTemplateModule({ template: 'slotted_plate', params: { thickness: 6 }, process: 'laser-cut' });
    expect(slot.solid?.features).toEqual([
      { op: 'extrude', sketch: { type: 'rect', width: 100, height: 36 }, height: 6 },
      { op: 'extrude', mode: 'cut', sketch: { type: 'rect', width: 42, height: 7, radius: 3.5 }, height: 6 },
    ]);
    expect(slot.manufacturing?.process).toBe('laser-cut');
    expect(() => buildTemplateModule({ template: 'slotted_plate', params: { width: 36, slot_length: 36 } })).toThrow(/around the slot/);
  });
});
