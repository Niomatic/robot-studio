import { expect, it } from 'vitest';
import { cutoutCentre, describeOutline, insertCorner, isBoxDraft, moveCorner, moveCutout, outlineDraft, outlineOf, removeCorner, roundCorner, sideMiddles } from './outlineModel';

const box = { width: 60, height: 40 };

it('keeps a rectangle a rectangle while its corners are rounded alike, and makes an outline of its own when a corner moves (brief 161)', () => {
  const draft = outlineDraft({ ...box, outline: { corner: 3 } });
  expect(draft.points).toEqual([[0, 0], [60, 0], [60, 40], [0, 40]]);
  expect(draft.radii).toEqual([3, 3, 3, 3]);
  expect(outlineOf(draft, 60, 40)).toEqual({ corner: 3 });
  expect(outlineOf(roundCorner(draft, null, 0), 60, 40)).toBeNull();
  const one = roundCorner(draft, 2, 8);
  expect(isBoxDraft(one, 60, 40)).toBe(false);
  expect(outlineOf(one, 60, 40)).toEqual({ points: draft.points, radii: [3, 3, 8, 3] });
  const pulled = moveCorner(draft, 1, [70, -5]);
  expect(outlineOf(pulled, 60, 40)).toMatchObject({ points: [[0, 0], [70, -5], [60, 40], [0, 40]] });
});

it('adds a corner in the middle of a side and takes one away, never below three', () => {
  const draft = outlineDraft(box);
  expect(sideMiddles(draft.points)[0]).toEqual([30, 0]);
  const more = insertCorner(draft, 0, [30, -10]);
  expect(more.points[1]).toEqual([30, -10]);
  expect(more.radii).toEqual([0, 0, 0, 0, 0]);
  expect(removeCorner(more, 1).points).toEqual(draft.points);
  expect(() => removeCorner(removeCorner(draft, 0), 0)).toThrow(/three corners/);
});

it('moves cutouts by their centre and says what the outline is', () => {
  expect(cutoutCentre({ kind: 'polygon', points: [[0, 0], [4, 0], [4, 2], [0, 2]] })).toEqual([2, 1]);
  expect(moveCutout({ kind: 'circle', at: [10, 10], diameter: 3 }, [1, -2])).toEqual({ kind: 'circle', at: [11, 8], diameter: 3 });
  expect(describeOutline(box)).toBe('Rectangle · 60 × 40 mm');
  expect(describeOutline({ ...box, outline: { corner: 5, cutouts: [{ kind: 'circle', at: [10, 10], diameter: 3 }] } })).toBe('Rounded R5 · 60 × 40 mm · 1 cutout');
  expect(describeOutline({ ...box, outline: { points: [[0, 0], [60, 0], [60, 40], [0, 40], [0, 20]], radii: [0, 2, 0, 0, 0] } })).toBe('Its own · 5 corners, rounded · 60 × 40 mm');
});
