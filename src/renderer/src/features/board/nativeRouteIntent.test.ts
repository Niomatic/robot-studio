import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import { nativeRouteIntent } from './nativeRouteIntent';

function fixture() {
  const p = createProject('Routing intent');
  p.nets = ['P', 'N'].map((id) => ({ id, name: 'Arbitrary ' + id, nodes: [] }));
  p.pcb.traces = [{ id: 'TR1', netId: 'P', layer: 'top', width: .3, points: [[5, 5], [30, 5]] }];
  p.pcb.routing = { pairs: [{ id: 'DP1', name: 'Data', positiveNetId: 'P', negativeNetId: 'N', width: .25, gap: .2, viaGap: .3 }], lengthTargets: [{ netId: 'P', target: 40, tolerance: .2 }], pairTargets: [{ pairId: 'DP1', length: { target: 50, tolerance: .3 }, skew: { target: 0, tolerance: .05 } }] };
  return p;
}

it('preserves explicit pair polarity when starting from the negative member', () => {
  const p = fixture();
  expect(nativeRouteIntent(p, () => undefined, { ...DEFAULT_PCB_VIEW, routeOperation: 'differential' }, 'N', 'pad:J2.1')).toMatchObject({ pairId: 'DP1', name: 'Data', netIds: ['P', 'N'], width: .25 });
  delete p.pcb.routing;
  expect(() => nativeRouteIntent(p, () => undefined, { ...DEFAULT_PCB_VIEW, routeOperation: 'differential' }, 'P', 'pad:J1.1')).toThrow(/Define or select/);
});

it('uses actual track width and saved target tolerance, preserving explicit overrides', () => {
  const p = fixture(), view = { ...DEFAULT_PCB_VIEW, routeOperation: 'tune-length' as const };
  expect(nativeRouteIntent(p, () => undefined, view, 'P', 'TR1:0')).toMatchObject({ width: .3, tuning: { target: 40, tolerance: .2 } });
  expect(nativeRouteIntent(p, () => undefined, { ...view, routeTarget: 45, routeTolerance: .1 }, 'P', 'TR1:0')).toMatchObject({ tuning: { target: 45, tolerance: .1 } });
  expect(() => nativeRouteIntent(p, () => undefined, view, 'P', 'pad:J1.1')).toThrow(/existing copper track/);
  expect(() => nativeRouteIntent(p, () => undefined, { ...view, routeSpacing: .4 }, 'P', 'TR1:0')).toThrow(/spacing needs at least 0.5 mm/);
});

it('accepts a zero signed skew and rejects absent targets or reversed amplitudes', () => {
  const p = fixture(), view = { ...DEFAULT_PCB_VIEW, routeOperation: 'tune-skew' as const, routePairId: 'DP1' };
  expect(nativeRouteIntent(p, () => undefined, view, 'P', 'TR1:0')).toMatchObject({ tuning: { target: 0, tolerance: .05 } });
  expect(nativeRouteIntent(p, () => undefined, { ...view, routeTarget: -.5 }, 'P', 'TR1:0')).toMatchObject({ tuning: { target: -.5 } });
  p.pcb.routing!.pairTargets = [];
  expect(() => nativeRouteIntent(p, () => undefined, view, 'P', 'TR1:0')).toThrow(/Set a target/);
  expect(() => nativeRouteIntent(p, () => undefined, { ...view, routeTarget: 0, routeMinAmplitude: 5, routeMaxAmplitude: 1 }, 'P', 'TR1:0')).toThrow(/Maximum meander/);
});

it('uses an assigned class preference while accepting manual widths within its actual limits', () => {
  const project = fixture();
  project.pcb.netClasses = { classes: [{ id: 'POWER', name: 'Logic power', minWidth: .2, trackWidth: .6, maxWidth: .8, clearance: .4 }], assignments: [{ netId: 'P', classId: 'POWER' }] };
  expect(nativeRouteIntent(project, () => undefined, DEFAULT_PCB_VIEW, 'P', 'pad:J1.1').width).toBe(.6);
  expect(nativeRouteIntent(project, () => undefined, { ...DEFAULT_PCB_VIEW, routeWidth: .3 }, 'P', 'pad:J1.1').width).toBe(.3);
  for (const routeWidth of [.15, 1]) expect(() => nativeRouteIntent(project, () => undefined, { ...DEFAULT_PCB_VIEW, routeWidth }, 'P', 'pad:J1.1')).toThrow(/0.2–0.8/);
  expect(nativeRouteIntent(project, () => undefined, DEFAULT_PCB_VIEW, 'N', 'pad:J2.1').width).toBe(.25);
});

it('uses class clearance for meander spacing, preserving actual existing track width', () => {
  const project = fixture();
  project.pcb.netClasses = { classes: [{ id: 'DATA', name: 'Data', minWidth: .2, trackWidth: .6, maxWidth: .8, clearance: .4 }], assignments: [{ netId: 'P', classId: 'DATA' }] };
  const view = { ...DEFAULT_PCB_VIEW, routeOperation: 'tune-length' as const, routeSpacing: .6 };
  expect(() => nativeRouteIntent(project, () => undefined, view, 'P', 'TR1:0')).toThrow(/spacing needs at least 0.7 mm/);
  expect(nativeRouteIntent(project, () => undefined, { ...view, routeSpacing: .8 }, 'P', 'TR1:0').width).toBe(.3);
});
