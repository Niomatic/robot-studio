import { describe, expect, it } from 'vitest';
import type { SheetLink } from '@core/schematicDrawing';
import { moveSegment, snapToGrid, wiresOf } from './wireEdit';

const pts = (list: [number, number][]) => list.map(([x, y]) => ({ x, y }));
const xy = (list: { x: number; y: number }[]) => list.map((p) => [p.x, p.y]);

describe('dragging a segment of a drawn run', () => {
  it('moves an inner segment across itself, the segments beside it stretching', () => {
    const run = pts([[0, 0], [40, 0], [40, 80], [100, 80]]);
    expect(xy(moveSegment(run, 1, 60))).toEqual([[0, 0], [60, 0], [60, 80], [100, 80]]);
  });

  it('keeps a stub on the pin a moved segment starts or ends on, and turns there', () => {
    const run = pts([[0, 0], [40, 0], [40, 80], [100, 80]]);
    expect(xy(moveSegment(run, 0, 20))).toEqual([[0, 0], [20, 0], [20, 20], [40, 20], [40, 80], [100, 80]]);
    expect(xy(moveSegment(run, 2, 120))).toEqual([[0, 0], [40, 0], [40, 120], [80, 120], [80, 80], [100, 80]]);
  });

  it('turns a straight run between two pins into a detour with a stub on each pin', () => {
    expect(xy(moveSegment(pts([[0, 0], [120, 0]]), 0, -40))).toEqual([[0, 0], [20, 0], [20, -40], [100, -40], [100, 0], [120, 0]]);
    expect(snapToGrid(31)).toBe(40);
  });

  it('stores every run of the net, with the moved one in place, as bend points between the pins', () => {
    const end = (partId: string, x: number) => ({ x, y: 0, side: 'right' as const, ref: { partId, pinId: '1' } });
    const links: SheetLink[] = [{ from: end('U1', 0), to: end('U2', 120), points: pts([[0, 0], [120, 0]]) }, { from: end('U2', 120), to: end('U3', 200), points: pts([[120, 0], [200, 0]]) }];
    expect(wiresOf(links, { index: 0, points: pts([[0, 0], [20, 0], [20, -40], [120, -40], [120, 0]]) })).toEqual([
      { from: { partId: 'U1', pinId: '1' }, to: { partId: 'U2', pinId: '1' }, via: [[20, 0], [20, -40], [120, -40]] },
      { from: { partId: 'U2', pinId: '1' }, to: { partId: 'U3', pinId: '1' }, via: [] },
    ]);
  });
});
