import { expect, it } from 'vitest';
import { addSketchPoint, closePointChain, enteredPoint, polygonProblem, sketchFromPoints, sketchProblem } from './sketchDraft';
import type { Vec2 } from '@core/types';

it('uses plane coordinates, signed corner offsets and polar lengths for exact placement', () => {
  const start: Vec2 = [10, -5];
  const end = enteredPoint('offset', -12.5, 7, start);
  expect(addSketchPoint('rect', [start], end)).toEqual({ profile: { type: 'rect', at: [3.75, -1.5], width: 12.5, height: 7 } });
  expect(addSketchPoint('circle', [start], enteredPoint('radius', 2.5, 0, start))).toEqual({ profile: { type: 'circle', radius: 2.5, at: start } });
  const up = enteredPoint('polar', 11.2, 90, start);
  expect(up).toEqual([10, 6.2]);
  expect(enteredPoint('coordinates', 2, -3, up)).toEqual([2, -3]);
  expect(addSketchPoint('polygon', [start, up], start)).toHaveProperty('error');
  const points: Vec2[] = [start, up, [0, 2]];
  expect(addSketchPoint('polygon', points, start)).toEqual(closePointChain('polygon', points));
  expect(closePointChain('polygon', points)).toMatchObject({ profile: { type: 'polygon', points } });
  expect(addSketchPoint('polygon', points, [9.9, -5], .2)).toEqual(closePointChain('polygon', points));
  expect(addSketchPoint('polygon', points, [9.9, -5])).toMatchObject({ points: [...points, [9.9, -5]] });
});

it('keeps spline fit points editable and closes with a click near the first point or Enter', () => {
  const knots: Vec2[] = [[0, 8], [12, 5], [9, -3], [0, -5], [-8, 1]];
  expect(addSketchPoint('spline', knots.slice(0, 4), knots[4])).toEqual({ points: knots });
  const closed = { type: 'spline', points: knots, at: [0, 0] };
  expect(addSketchPoint('spline', knots, [0, 8.01], .1)).toEqual({ profile: closed });
  expect(closePointChain('spline', knots)).toEqual({ profile: closed });
  expect(sketchProblem({ type: 'spline', points: [[0, 0], [5, 5], [5, 0], [0, 5]] })).toMatch(/cross|touch/i);
});

it('captures profiles in the current plane and rejects degenerate point choices', () => {
  expect(sketchFromPoints('rect', [[4, -3], [-2, 5]], [10, 20])).toEqual({ type: 'rect', width: 6, height: 8, at: [11, 21] });
  expect(sketchFromPoints('circle', [[-2, 4], [1, 8]], [2, 0])).toEqual({ type: 'circle', radius: 5, at: [0, 4] });
  expect(sketchFromPoints('polygon', [[0, 0], [3, 0], [0, 4]])).toMatchObject({ type: 'polygon', points: [[0, 0], [3, 0], [0, 4]] });
  expect(sketchFromPoints('rect', [[1, 0], [1, 9]])).toBeNull();
  expect(sketchFromPoints('polygon', [[0, 0], [1, 1], [2, 2]])).toBeNull();
  expect(sketchFromPoints('rect', [[0, 0], [.005, .015]])).toEqual({ type: 'rect', width: .005, height: .015, at: [.0025, .0075] });
});

it('rejects crossing, touching, or retraced edges and permits a straight or nearly straight divided edge', () => {
  expect(polygonProblem([[0, 0], [8, 6], [0, 6], [10, 0]])).toMatch(/crosses/);
  expect(polygonProblem([[0, 0], [8, 0], [8, 8], [3, 0], [0, 8]])).toMatch(/touches/);
  expect(polygonProblem([[0, 0], [8, 0], [6, 0], [8, 8], [0, 8]])).toMatch(/back/);
  expect(polygonProblem([[0, 0], [4, .00000001], [8, 0], [8, 8], [0, 8]])).toBeNull();
  expect(polygonProblem([[0, 0], [4, 0], [8, 0], [8, 8], [0, 8]])).toBeNull();
});
