import { expect, it } from 'vitest';
import { pcbTraceAnchor, snapPcbPoint } from './pcbRouteAnchor';
import type { PcbTrace, Vec2 } from './types';

const trace = (points: Vec2[]): PcbTrace => ({ id: 'TR1', netId: 'N1', layer: 'top', width: 0.25, points });

it('projects a raw click onto the nearest segment, including diagonal and bent copper', () => {
  const copper = trace([[1, 2], [11, 2], [11, 12]]), before = structuredClone(copper);
  expect(pcbTraceAnchor(copper, [5.25, 2.2])).toEqual([5.25, 2]);
  expect(pcbTraceAnchor(copper, [10.8, 8.75])).toEqual([11, 8.75]);
  expect(pcbTraceAnchor(trace([[0, 0], [10, 10]]), [7, 5])).toEqual([6, 6]);
  expect(copper).toEqual(before);
});

it('clamps to exact fractional endpoints instead of snapping them or recomputing their coordinates', () => {
  const a: Vec2 = [1.123456789, 2.987654321], b: Vec2 = [8.123456789, 9.987654321];
  const copper = trace([a, b]);
  const start = pcbTraceAnchor(copper, [-20, -20]), end = pcbTraceAnchor(copper, [30, 30]);
  expect(start).toEqual(a);
  expect(end).toEqual(b);
  expect(start).not.toBe(a);
  expect(end).not.toBe(b);
  const vertex = pcbTraceAnchor(trace([a, b, [8.123456789, 15]]), b);
  expect(vertex).toEqual(b);
});

it('handles repeated or single vertices without dividing by zero or losing the nearest real segment', () => {
  expect(pcbTraceAnchor(trace([[1, 2], [1, 2], [11, 2]]), [5, 3])).toEqual([5, 2]);
  expect(pcbTraceAnchor(trace([[1.25, 2.75], [1.25, 2.75]]), [5, 3])).toEqual([1.25, 2.75]);
  expect(pcbTraceAnchor(trace([[1.25, 2.75]]), [5, 3])).toEqual([1.25, 2.75]);
  expect(() => pcbTraceAnchor(trace([]), [0, 0])).toThrow(/at least one point/);
  expect(() => pcbTraceAnchor(trace([[1, 2], [3, 4]]), [NaN, 2])).toThrow(/finite/);
});

it('snaps positive, negative and fractional free cursor coordinates without mutating input', () => {
  const at: Vec2 = [1.13, -1.13];
  expect(snapPcbPoint(at, 0.25)).toEqual([1.25, -1.25]);
  expect(at).toEqual([1.13, -1.13]);
  expect(snapPcbPoint([0.12, -0.12], 0.5)).toEqual([0, 0]);
  expect(Object.is(snapPcbPoint([-0.1, -0], 0.5)[0], -0)).toBe(false);
  expect(snapPcbPoint([1.25, -2.75], 0.25)).toEqual([1.25, -2.75]);
});

it('rejects a non-finite cursor or an invalid grid explicitly', () => {
  for (const grid of [0, -1, NaN, Infinity]) expect(() => snapPcbPoint([1, 2], grid)).toThrow(/positive finite grid/);
  expect(() => snapPcbPoint([Infinity, 2], 0.5)).toThrow(/finite/);
  expect(() => snapPcbPoint([1, 2], Number.MIN_VALUE)).toThrow(/too small/);
});
