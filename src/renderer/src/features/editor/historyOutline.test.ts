import { describe, expect, it } from 'vitest';
import type { Feature } from '@core/solid';
import { needsSourceOutline, outlineSource } from './historyOutline';

const stock: Feature = { op: 'box', size: [20, 16, 6] };
const cut: Feature = { op: 'hole', diameter: 3, at: [3, 4, 3] };
const turn: Feature = { op: 'rotate', angle: 60, axis: [0, 0, 1] };
const shift: Feature = { op: 'translate', by: [4, 8, 6] };
const features: Feature[] = [{ op: 'body', features: [stock, cut, turn] }, stock, shift];

describe('historical boundaries in the displayed frame', () => {
  it('carries a buried primitive and the face edges of a filled hole through nested placements in order', () => {
    expect(outlineSource(features, [0, 0])).toEqual({ steps: [stock, turn, shift], faceOwner: null });
    expect(outlineSource(features, [0, 1])).toEqual({ steps: [stock, cut, turn, shift], faceOwner: 1 });
    expect(outlineSource(features, [0, 4])).toBeNull();
  });
  it('distinguishes a genuinely merged face from downstream placements or several faces of the same body', () => {
    const separate = [[[0, 0], [0, 2], [2]], [[1], [2]]];
    expect(needsSourceOutline(features, [0, 0], separate)).toBe(false);
    expect(needsSourceOutline(features, [0], separate)).toBe(false);
    expect(needsSourceOutline(features, [0, 1], separate)).toBe(true);
    expect(needsSourceOutline(features, [0], [[[0, 0], [1]]])).toBe(true);
  });
});
