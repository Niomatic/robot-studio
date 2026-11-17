import { describe, expect, it } from 'vitest';
import { normalizePcbGraphic } from '@core/pcbGraphics';
import { createProject } from '@core/project';
import { CLICKS_TO_FINISH, draftGraphic, drawingHint, graphicAnchor, nextGraphicId } from './graphicsModel';

const pcb = createProject('Drawing').pcb, text = { text: 'GND', height: 1.2 };

describe('drawing a silkscreen or mask graphic (brief 155)', () => {
  it('makes of the clicks and the pointer the shape each tool draws, and one KiCad takes', () => {
    expect(draftGraphic('T', 'text', 'top-silk', [], [10, 10], text)).toMatchObject({ kind: 'text', at: [10, 10], text: 'GND', height: 1.2, width: .18 });
    expect(draftGraphic('R', 'rect', 'top-mask', [[5, 5]], [9, 8], text)).toMatchObject({ kind: 'rect', from: [5, 5], to: [9, 8], filled: true, width: 0 });
    expect(draftGraphic('R', 'rect', 'top-silk', [[5, 5]], [9, 8], text)).toMatchObject({ filled: false, width: .15 });
    expect(draftGraphic('C', 'circle', 'bottom-silk', [[10, 10]], [13, 14], text)).toMatchObject({ kind: 'circle', radius: 5 });
    // A polygon of two points shows as a line until it has a third.
    expect(draftGraphic('P', 'polygon', 'top-silk', [[1, 1]], [5, 1], text)).toMatchObject({ kind: 'line' });
    expect(draftGraphic('P', 'polygon', 'top-silk', [[1, 1], [5, 1]], [3, 4], text)).toMatchObject({ kind: 'polygon', points: [[1, 1], [5, 1], [3, 4]] });
    expect(draftGraphic('L', 'line', 'top-silk', [], [1, 1], text)).toBeNull();
    for (const graphic of [draftGraphic('T', 'text', 'top-silk', [[10, 10]], null, text), draftGraphic('R', 'rect', 'top-mask', [[5, 5], [9, 8]], null, text), draftGraphic('P', 'polygon', 'bottom-mask', [[1, 1], [5, 1], [3, 4]], null, text)]) expect(() => normalizePcbGraphic(graphic, pcb)).not.toThrow();
  });

  it('names a new graphic by what it is, and says what to do next', () => {
    expect(nextGraphicId({ ...pcb, graphics: [normalizePcbGraphic({ id: 'TEXT1', layer: 'top-silk', kind: 'text', at: [5, 5], text: 'A' }, pcb)] }, 'text', 'top-silk')).toBe('TEXT2');
    expect(nextGraphicId(pcb, 'rect', 'bottom-mask')).toBe('MASK1');
    expect(nextGraphicId(pcb, 'line', 'top-silk')).toBe('SILK1');
    expect(CLICKS_TO_FINISH).toMatchObject({ text: 1, rect: 2, circle: 2, line: null, polygon: null });
    expect(drawingHint('rect', 1)).toBe('Click the opposite corner');
    expect(graphicAnchor(normalizePcbGraphic({ id: 'C', layer: 'top-silk', kind: 'circle', center: [7, 8], radius: 1 }, pcb))).toEqual([7, 8]);
  });
});
