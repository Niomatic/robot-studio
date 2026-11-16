import { expect, it } from 'vitest';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import type { PcbRouteStretch } from '@core/pcbRouteGeometry';
import type { Vec2 } from '@core/types';
import { appendRouteLeg, routePayload, transitionRouteLayer, type BoardPathDraft } from './boardRouteDraft';

it('reuses a pending through-via when its layer destination changes without moving', () => {
  const draft: BoardPathDraft = { netId: 'N1', net: 'SIGNAL', width: .25, source: { projectId: 'P1', boardId: 'PCB1' }, expectedSource: 'source', stretches: [{ layer: 'top', points: [[10, 20], [30, 20]] }, { layer: 'inner1', points: [[30, 20]] }] };
  const before = structuredClone(draft);
  expect(transitionRouteLayer(draft, 'inner2', [30, 20], DEFAULT_PCB_VIEW)).toEqual([draft.stretches[0], { layer: 'inner2', points: [[30, 20]] }]);
  expect(transitionRouteLayer(draft, 'top', [30, 20], DEFAULT_PCB_VIEW)).toEqual([draft.stretches[0]]);
  const start = { ...draft, stretches: [{ layer: 'top' as const, points: [[10, 20] as Vec2] }] };
  expect(transitionRouteLayer({ ...start, startThrough: true }, 'bottom', [10, 20], DEFAULT_PCB_VIEW)).toEqual([{ layer: 'bottom', points: [[10, 20]] }]);
  expect(transitionRouteLayer(start, 'bottom', [10, 20], DEFAULT_PCB_VIEW)).toHaveLength(2);
  expect(draft).toEqual(before);
});

it('appends a complete 45-degree elbow with the exact physical endpoint', () => {
  const stretches: PcbRouteStretch[] = [{ layer: 'top', points: [[2, 3]] }];
  const endpoint: Vec2 = [11.123456789, 8];
  const result = appendRouteLeg(stretches, endpoint, DEFAULT_PCB_VIEW);
  expect(result).toEqual([{ layer: 'top', points: [[2, 3], [7, 8], endpoint] }]);
  expect(result[0].points.at(-1)).toEqual([11.123456789, 8]);
  expect(result[0].points.at(-1)).not.toBe(endpoint);
  expect(stretches).toEqual([{ layer: 'top', points: [[2, 3]] }]);
  expect(endpoint).toEqual([11.123456789, 8]);
});

it('extends only the current layer and retains shared via anchors even on a collinear route', () => {
  const via: Vec2 = [5.123456789, 1];
  const stretches: PcbRouteStretch[] = [
    { layer: 'top', points: [[1, 1], via] },
    { layer: 'inner1', points: [via, [8, 1]] },
    { layer: 'bottom', points: [[8, 1]] },
  ];
  const before = structuredClone(stretches);
  const result = appendRouteLeg(stretches, [12, 1], DEFAULT_PCB_VIEW);
  expect(result).toEqual([...before.slice(0, 2), { layer: 'bottom', points: [[8, 1], [12, 1]] }]);
  expect(stretches).toEqual(before);
  expect(result[1].points.at(-1)).toEqual(result[2].points[0]);
  expect(result[0].points.at(-1)).toEqual(result[1].points[0]);
  expect(result[2]).not.toBe(stretches[2]);
  result[2].points[0][0] = 99;
  expect(stretches).toEqual(before);
});

it('uses the active corner mode and alternate preset for both preview and committed clicks', () => {
  const stretches: PcbRouteStretch[] = [{ layer: 'top', points: [[2, 3]] }];
  const endpoint: Vec2 = [11, 8];
  expect(appendRouteLeg(stretches, endpoint, { routeMode: '45', routeAlternate: true })[0].points).toEqual([[2, 3], [6, 3], [11, 8]]);
  expect(appendRouteLeg(stretches, endpoint, { routeMode: 'orthogonal', routeAlternate: false })[0].points).toEqual([[2, 3], [11, 3], [11, 8]]);
  expect(appendRouteLeg(stretches, endpoint, { routeMode: 'orthogonal', routeAlternate: true })[0].points).toEqual([[2, 3], [2, 8], [11, 8]]);
  expect(appendRouteLeg(stretches, endpoint, { routeMode: 'free', routeAlternate: true })[0].points).toEqual([[2, 3], [11, 8]]);
});

it('removes duplicate click vertices and sends one board-scoped path with its captured source', () => {
  const stretches: PcbRouteStretch[] = [{ layer: 'top', points: [[2, 3], [7, 8], [11, 8]] }];
  const same = appendRouteLeg(stretches, [11, 8], DEFAULT_PCB_VIEW);
  expect(same).toEqual(stretches);
  const draft: BoardPathDraft = {
    netId: 'N1', net: 'SIGNAL', width: 0.375, startThrough: true,
    source: { projectId: 'P1', boardId: 'PCB2' }, expectedSource: 'captured source', stretches: same,
  };
  expect(routePayload(draft)).toEqual({ projectId: 'P1', boardId: 'PCB2', net: 'N1', width: 0.375, expectedSource: 'captured source', stretches });
});
