import { describe, expect, it } from 'vitest';
import type { Curve2 } from '@core/drawing/types';
import type { Feature } from '@core/solid';
import { localKernel } from './Kernel';

/** A 60 × 40 × 10 plate with rounded corners, a through hole Ø8, a blind hole Ø4 × 6 and a through hole made by cutting an extruded circle. */
const PLATE: Feature[] = [
  { op: 'box', size: [60, 40, 10], center: [0, 0, 5] },
  { op: 'hole', diameter: 8, at: [10, 5, 10] },
  { op: 'hole', diameter: 4, at: [-20, -10, 10], depth: 6 },
  { op: 'fillet', radius: 5, edges: { direction: 'Z' } },
  { op: 'extrude', sketch: { type: 'circle', radius: 3, at: [-10, 10] }, height: 30, offset: -5, mode: 'cut' },
];

const circles = (curves: Curve2[]) => curves.filter((c): c is Extract<Curve2, { kind: 'arc' }> => c.kind === 'arc' && c.to - c.from === 360);

describe('kernel: the lines of a drawing', () => {
  it('projects a view with the hidden lines told apart, and keeps circles circles', async () => {
    const { views } = await localKernel.drawing(PLATE, {}, [
      { id: 'top', out: [0, 0, 1], right: [1, 0, 0], hidden: true },
      { id: 'front', out: [0, -1, 0], right: [1, 0, 0], hidden: true },
      { id: 'iso', out: [1, -1, 1], right: [1, 1, 0], hidden: false },
    ]);
    const [top, front, iso] = views;
    // From above all three holes are seen as circles where they are, x to the right and y up.
    expect(circles(top.visible).map((c) => [c.c, c.r])).toEqual(expect.arrayContaining([[[10, 5], 4], [[-20, -10], 2], [[-10, 10], 3]]));
    expect(top.visible.filter((c) => c.kind === 'arc' && c.r === 5 && c.to - c.from === 90)).toHaveLength(4);
    expect(top.visible.filter((c) => c.kind === 'line')).toHaveLength(4);
    // From the front nothing round is left: the plate is a 60 × 10 rectangle, and the holes are hidden lines.
    expect(front.visible.every((c) => c.kind === 'line')).toBe(true);
    const xs = front.visible.flatMap((c) => (c.kind === 'line' ? [c.a[0], c.b[0]] : []));
    const ys = front.visible.flatMap((c) => (c.kind === 'line' ? [c.a[1], c.b[1]] : []));
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([-30, 30, 0, 10]);
    expect(front.hidden.some((c) => c.kind === 'line' && c.a[0] === 6 && c.b[0] === 6)).toBe(true);
    // The isometric view asked for no hidden lines; its circles are ellipses, given as points.
    expect(iso.hidden).toEqual([]);
    expect(iso.visible.some((c) => c.kind === 'poly')).toBe(true);
  });

  it('cuts a section and returns the outline of the cut faces', async () => {
    const { views } = await localKernel.drawing(PLATE, {}, [{ id: 'a', out: [0, 1, 0], right: [-1, 0, 0], hidden: false, cutAt: 5 }]);
    const [section] = views;
    expect(section.error).toBeUndefined();
    // The plane y = 5 goes through the middle of the Ø8 hole: the cut face is in two pieces, 36 and 16 wide.
    expect(section.cut).toHaveLength(2);
    const widths = section.cut!.map((loop) => {
      const x = loop.flatMap((c) => (c.kind === 'line' ? [c.a[0], c.b[0]] : []));
      return Math.max(...x) - Math.min(...x);
    });
    expect(widths.sort((a, b) => a - b)).toEqual([16, 36]);
    const miss = await localKernel.drawing(PLATE, {}, [{ id: 'a', out: [0, 1, 0], right: [-1, 0, 0], hidden: false, cutAt: 80 }]);
    expect(miss.views[0].error).toMatch(/does not pass through/);
  });

  it('measures every cylindrical face: how long, how far round, and whether a hole is blind', async () => {
    const { cylinders } = await localKernel.drawing(PLATE, {}, []);
    const of = (radius: number) => cylinders.filter((c) => c.radius === radius);
    expect(of(4)).toMatchObject([{ hole: true, sweep: 1, closed: [false, false] }]);
    expect(of(4)[0].to - of(4)[0].from).toBeCloseTo(10);
    expect(of(3)).toMatchObject([{ hole: true, sweep: 1, closed: [false, false] }]);
    const blind = of(2)[0];
    expect(blind.to - blind.from).toBeCloseTo(6);
    expect(blind.closed!.filter(Boolean)).toHaveLength(1);
    // The four rounded corners are a quarter turn each, and no holes.
    expect(of(5)).toHaveLength(4);
    for (const corner of of(5)) expect(corner).toMatchObject({ hole: false, sweep: 0.25 });
  });
});
