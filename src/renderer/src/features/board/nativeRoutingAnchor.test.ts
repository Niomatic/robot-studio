import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { PcbTrace } from '@core/types';
import type { NativeRouteCandidate } from '@core/pcbNativeRouting';
import { nativeChangedCopper, nativeCopperAnchor, nativeEmptyHeadAt } from './nativeRoutingAnchor';

it('allows a native via at a fixed zero-length pair head without accepting an unreachable cursor', () => {
  const candidate: NativeRouteCandidate = { status: 'blocked', traces: [], vias: [], heads: [{ netId: 'P', layer: 'top', width: .25, points: [[30, 10]] }, { netId: 'N', layer: 'top', width: .25, points: [[30, 11]] }] };
  expect(nativeEmptyHeadAt(candidate, [30, 10])).toBe(true);
  expect(nativeEmptyHeadAt(candidate, [32, 10])).toBe(false);
  expect(nativeEmptyHeadAt({ ...candidate, heads: [{ ...candidate.heads![0], points: [[5, 10], [30, 10]] }] }, [30, 10])).toBe(false);
  expect(nativeEmptyHeadAt({ ...candidate, heads: [] }, [30, 10])).toBe(false);
});

function fixture(points: PcbTrace['points'] = [[1, 2], [11, 2], [11, 12]]) {
  const project = createProject('Native anchor');
  project.pcb.traces = [{ id: 'TR1', netId: 'N1', layer: 'top', width: .25, points }];
  project.pcb.vias = [{ id: 'VI1', netId: 'N1', at: [14.123456789, 3.987654321], diameter: .8, drill: .4 }];
  return project;
}

it('maps a stored polyline click to its actual source edge and projected position', () => {
  const project = fixture(), before = structuredClone(project);
  expect(nativeCopperAnchor(project, 'TR1', [5.123456789, 2.2], false)).toEqual({ id: 'TR1:0', netId: 'N1', at: [5.123456789, 2] });
  const vertical = nativeCopperAnchor(project, 'TR1', [11.2, 8.123456789], false);
  expect(vertical).toMatchObject({ id: 'TR1:1', netId: 'N1' });
  expect(vertical!.at[0]).toBe(11);
  expect(vertical!.at[1]).toBeCloseTo(8.123456789, 12);
  expect(project).toEqual(before);
});

it('keeps a current native candidate UID rather than appending a second source-edge suffix', () => {
  const project = fixture(); project.pcb.traces[0].id = 'native-new-42';
  expect(nativeCopperAnchor(project, 'native-new-42', [11.2, 8], true)).toEqual({ id: 'native-new-42', netId: 'N1', at: [11, 8] });
  project.pcb.traces[0].id = 'TR1:1';
  expect(nativeCopperAnchor(project, 'TR1:1', [5, 2.1], true)?.id).toBe('TR1:1');
});

it('uses the actual via center and returns null for missing copper', () => {
  const project = fixture();
  expect(nativeCopperAnchor(project, 'VI1', [14.4, 4.2], false)).toEqual({ id: 'VI1', netId: 'N1', at: [14.123456789, 3.987654321] });
  expect(nativeCopperAnchor(project, 'missing', [0, 0], false)).toBeNull();
});

it('ignores degenerate stored edges that are absent from the native snapshot, retaining real source indices', () => {
  const project = fixture([[10, 0], [10, 0], [10, 10]]);
  expect(nativeCopperAnchor(project, 'TR1', [10.1, 0], false)).toEqual({ id: 'TR1:1', netId: 'N1', at: [10, 0] });
  project.pcb.traces[0].points = [[10, 0], [10, 0]];
  expect(nativeCopperAnchor(project, 'TR1', [10.1, 0], false)).toBeNull();
});

it('marks split foreign copper and a moved via while keeping reversed or rounded unchanged geometry quiet', () => {
  const project = fixture();
  project.pcb.traces.push({ id: 'TR2', netId: 'N2', layer: 'bottom', width: .6, points: [[0, 5], [10, 5]] });
  project.pcb.vias.push({ id: 'VI2', netId: 'N2', at: [18, 4], diameter: .8, drill: .4 });
  const candidate: NativeRouteCandidate = {
    status: 'routing',
    traces: [
      { id: 'unchanged-reversed', sourceId: 'TR1:0', netId: 'N1', net: 'SIGNAL', layer: 'top', width: .25, points: [[11, 2], [1, 2]] },
      { id: 'foreign-left', sourceId: 'TR2:0', netId: 'N2', net: 'FOREIGN', layer: 'bottom', width: .6, points: [[0, 5], [3, 5]] },
      { id: 'foreign-detour', sourceId: 'TR2:0', netId: 'N2', net: 'FOREIGN', layer: 'bottom', width: .6, points: [[3, 5], [7, 7]] },
      { id: 'foreign-right', sourceId: 'TR2:0', netId: 'N2', net: 'FOREIGN', layer: 'bottom', width: .6, points: [[7, 7], [10, 5]] },
      { id: 'new-route', netId: 'N1', net: 'SIGNAL', layer: 'top', width: .25, points: [[20, 20], [21, 21]] },
    ],
    vias: [
      { ...project.pcb.vias[0], id: 'moved-via', sourceId: 'VI1', net: 'SIGNAL', at: [15.123456789, 3.987654321] },
      { ...project.pcb.vias[1], id: 'unchanged-rounded-via', sourceId: 'VI2', net: 'FOREIGN', at: [18.00000001, 4] },
    ],
  };
  const before = structuredClone({ project, candidate });
  expect(nativeChangedCopper(project, candidate)).toEqual(new Set(['foreign-left', 'foreign-detour', 'foreign-right', 'moved-via']));
  expect({ project, candidate }).toEqual(before);
});
