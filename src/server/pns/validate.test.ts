import { describe, expect, it } from 'vitest';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import type { PnsActiveRoute, PnsCandidate, PnsPoint } from './contract';
import { pnsSnapshot } from './snapshot';
import { validateCandidate, validateMetrics } from './validate';

const at = (x: number, y: number): PnsPoint => [x * 1_000_000, y * 1_000_000];
function fixture() {
  const project = electricalFixture(), routeNetId = project.nets[0].id;
  project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  project.nets.push({ id: 'FOREIGN', name: 'FOREIGN_SIGNAL', nodes: project.parts.map((part) => ({ partId: part.id, pinId: 'NC' })) });
  project.pcb.traces = [{ id: 'old', netId: 'FOREIGN', layer: 'inner2', width: .4, points: [[30, 10], [30, 30]] }];
  project.pcb.vias = [{ id: 'oldVia', netId: 'FOREIGN', at: [30, 25], drill: .6, diameter: 1.1 }];
  const snapshot = pnsSnapshot(project, fixtureLookup(project));
  const candidate: PnsCandidate = { status: 'routing', traces: [
    { id: 'shifted:0', sourceId: 'old:0', netId: 'FOREIGN', layer: 'inner2', widthNm: 400_000, pointsNm: [at(30, 10), at(32, 10)] },
    { id: 'shifted:1', sourceId: 'old:0', netId: 'FOREIGN', layer: 'inner2', widthNm: 400_000, pointsNm: [at(32, 10), at(32, 30)] },
    { id: 'new:0', netId: routeNetId, layer: 'top', widthNm: 250_000, pointsNm: [at(20, 20), at(40, 20)] },
  ], vias: [
    { id: 'shiftedVia', sourceId: 'oldVia', netId: 'FOREIGN', atNm: at(32, 25), drillNm: 600_000, diameterNm: 1_100_000 },
    { id: 'newVia', netId: routeNetId, atNm: at(25, 20), drillNm: 400_000, diameterNm: 800_000 },
  ], heads: [{ layer: 'inner1', netId: routeNetId, widthNm: 250_000, pointsNm: [at(40, 20), at(45, 25)] }] };
  return { snapshot, candidate, routeNetId };
}

describe('native PNS interchange validation (not a routing-engine proof)', () => {
  it('accepts lineage-preserving foreign-net splits and via movement and returns detached millimetres', () => {
    const { snapshot, candidate, routeNetId } = fixture(), source = structuredClone(snapshot), reply = structuredClone(candidate);
    const result = validateCandidate(candidate, snapshot, routeNetId);
    expect(result.traces[0]).toEqual({ id: 'shifted:0', sourceId: 'old:0', netId: 'FOREIGN', net: 'FOREIGN_SIGNAL', layer: 'inner2', width: .4, points: [[30, 10], [32, 10]] });
    expect(result.vias[0]).toEqual({ id: 'shiftedVia', sourceId: 'oldVia', netId: 'FOREIGN', net: 'FOREIGN_SIGNAL', at: [32, 25], drill: .6, diameter: 1.1 });
    expect(result.heads).toEqual([{ layer: 'inner1', netId: routeNetId, width: .25, points: [[40, 20], [45, 25]] }]);
    result.traces[0].points[0][0]++; result.vias[0].at[0]++;
    expect(snapshot).toEqual(source); expect(candidate).toEqual(reply);
  });

  it('preserves an existing narrower width while enforcing the routing minimum on new copper and heads', () => {
    const { snapshot, candidate, routeNetId } = fixture();
    snapshot.traces[0].widthNm = 150_000;
    candidate.traces.slice(0, 2).forEach((trace) => { trace.widthNm = 150_000; });
    expect(validateCandidate(candidate, snapshot, routeNetId).traces[0].width).toBe(.15);
    candidate.traces[2].widthNm = 150_000;
    expect(() => validateCandidate(candidate, snapshot, routeNetId)).toThrow(/minimum width/);
    candidate.traces[2].widthNm = 250_000; candidate.heads![0].widthNm = 150_000;
    expect(() => validateCandidate(candidate, snapshot, routeNetId)).toThrow(/minimum width/);
  });

  it('preserves existing via dimensions supported by the canonical route command', () => {
    const { snapshot, candidate, routeNetId } = fixture();
    snapshot.vias[0].drillNm = candidate.vias[0].drillNm = 3_500_000;
    snapshot.vias[0].diameterNm = candidate.vias[0].diameterNm = 3_600_000;
    expect(validateCandidate(candidate, snapshot, routeNetId).vias[0]).toMatchObject({ drill: 3.5, diameter: 3.6 });
  });

  it.each([
    ['unknown net', (value: PnsCandidate) => { value.traces[0].netId = 'missing'; }, /unknown net/],
    ['unknown trace lineage', (value: PnsCandidate) => { value.traces[0].sourceId = 'missing'; }, /unknown trace source/],
    ['changed existing net', (value: PnsCandidate) => { value.traces[0].netId = 'N1'; }, /existing trace/],
    ['changed existing width', (value: PnsCandidate) => { value.traces[0].widthNm = 500_000; }, /existing trace/],
    ['changed existing layer', (value: PnsCandidate) => { value.traces[0].layer = 'inner1'; }, /existing trace/],
    ['new foreign-net copper', (value: PnsCandidate) => { delete value.traces[0].sourceId; }, /routing net/],
    ['duplicate copper ID', (value: PnsCandidate) => { value.vias[0].id = value.traces[0].id; }, /duplicate copper ID/],
    ['disabled inner layer', (value: PnsCandidate) => { value.traces[2].layer = 'inner4'; }, /disabled copper layer/],
    ['outside board', (value: PnsCandidate) => { value.traces[2].pointsNm[1][0] = -1; }, /outside the board/],
    ['zero-length segment', (value: PnsCandidate) => { value.traces[2].pointsNm[1] = [...value.traces[2].pointsNm[0]]; }, /zero-length/],
    ['unknown via lineage', (value: PnsCandidate) => { value.vias[0].sourceId = 'old:0'; }, /unknown via source/],
    ['changed existing via dimensions', (value: PnsCandidate) => { value.vias[0].drillNm = 500_000; }, /existing via/],
    ['duplicated existing via', (value: PnsCandidate) => { value.vias.push({ ...value.vias[0], id: 'duplicate' }); }, /duplicated an existing via/],
    ['new foreign-net via', (value: PnsCandidate) => { delete value.vias[0].sourceId; }, /routing net/],
    ['undersized configured via', (value: PnsCandidate) => { value.vias[1].diameterNm = 700_000; }, /configured dimensions/],
    ['insufficient annulus', (value: PnsCandidate) => { value.vias[1].diameterNm = 590_000; }, /annular copper/],
    ['foreign-net preview', (value: PnsCandidate) => { value.heads![0].netId = 'FOREIGN'; }, /preview heads/],
  ] as const)('rejects %s', (_name, mutate, message) => {
    const { snapshot, candidate, routeNetId } = fixture(); mutate(candidate);
    expect(() => validateCandidate(candidate, snapshot, routeNetId)).toThrow(message);
  });

  it('rejects non-integer, oversized and future geometry instead of silently dropping it', () => {
    const { snapshot, candidate, routeNetId } = fixture();
    for (const coordinate of [.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      const value = structuredClone(candidate); value.traces[0].pointsNm[0][0] = coordinate;
      expect(() => validateCandidate(value, snapshot, routeNetId)).toThrow();
    }
    for (const value of [
      { ...candidate, arcs: [] },
      { ...candidate, vias: [{ ...candidate.vias[0], layers: ['top', 'inner1'] }] },
      { ...candidate, traces: Array.from({ length: 100001 }, () => candidate.traces[0]) },
    ]) expect(() => validateCandidate(value, snapshot, routeNetId)).toThrow();
    expect(() => validateCandidate(candidate, snapshot, 'unknown routing net')).toThrow(/routing net/);
  });

  it('keeps blocked/idle status and empty start heads without implying a successful commit', () => {
    const { snapshot, candidate, routeNetId } = fixture();
    candidate.status = 'blocked'; candidate.heads![0].pointsNm = [];
    expect(validateCandidate(candidate, snapshot, routeNetId)).toMatchObject({ status: 'blocked', heads: [{ points: [] }] });
    candidate.status = 'idle'; delete candidate.heads;
    expect(validateCandidate(candidate, snapshot, routeNetId)).not.toHaveProperty('heads');
  });

  it('retains the authoritative active layer without preview heads and rejects a disabled native layer', () => {
    const { snapshot, candidate, routeNetId } = fixture();
    candidate.activeLayer = 'top'; candidate.heads = [];
    expect(validateCandidate(candidate, snapshot, routeNetId)).toMatchObject({ activeLayer: 'top', heads: [] });
    candidate.activeLayer = 'inner4';
    expect(() => validateCandidate(candidate, snapshot, routeNetId)).toThrow(/disabled copper layer/);
  });

  it('allows only the two explicit active pair nets and preserves source metadata through tuning', () => {
    const { snapshot, candidate, routeNetId } = fixture();
    const active: PnsActiveRoute = { mode: 'differential', netIds: [routeNetId, 'FOREIGN'], widthNm: 250_000, pair: { positiveNetId: routeNetId, negativeNetId: 'FOREIGN', gapNm: 150_000, viaGapNm: 100_000 } };
    candidate.traces.push({ id: 'companion', netId: 'FOREIGN', layer: 'inner2', widthNm: 250_000, pointsNm: [at(10, 10), at(20, 10)] });
    expect(validateCandidate(candidate, snapshot, routeNetId, active).traces.at(-1)).toMatchObject({ netId: 'FOREIGN', width: .25 });
    candidate.traces.at(-1)!.widthNm = 260_000;
    expect(() => validateCandidate(candidate, snapshot, routeNetId, active)).toThrow(/saved pair width/);
    candidate.traces = candidate.traces.slice(0, 2); candidate.vias = candidate.vias.slice(0, 1); delete candidate.heads;
    expect(validateCandidate(candidate, snapshot, routeNetId, { ...active, mode: 'tune-pair' }).traces).toHaveLength(2);
    delete candidate.traces[0].sourceId;
    expect(() => validateCandidate(candidate, snapshot, routeNetId, { ...active, mode: 'tune-pair' })).toThrow(/lineage/);
  });

  it('checks native measurement polarity, target identity and physical pad intents instead of trusting labels', () => {
    const { snapshot, routeNetId } = fixture();
    const active: PnsActiveRoute = { mode: 'tune-skew', netIds: [routeNetId, 'FOREIGN'], widthNm: 250_000, pair: { positiveNetId: routeNetId, negativeNetId: 'FOREIGN', gapNm: 200_000, viaGapNm: 200_000 }, tuning: { targetNm: -2_000_000, toleranceNm: 100_000, spacingNm: 600_000, minAmplitudeNm: 200_000, maxAmplitudeNm: 1_000_000 } };
    const metric = { mode: 'tune-skew', positiveNetId: routeNetId, negativeNetId: 'FOREIGN', positiveLengthNm: 50_000_000, negativeLengthNm: 52_000_000, skewNm: -2_000_000, targetNm: -2_000_000, toleranceNm: 100_000, tuningStatus: 'tuned' };
    expect(validateMetrics(metric, snapshot, active)).toMatchObject({ skew: -2, target: -2, positiveLength: 50, negativeLength: 52 });
    expect(() => validateMetrics({ ...metric, negativeNetId: routeNetId }, snapshot, active)).toThrow(/pair/);
    expect(() => validateMetrics({ ...metric, targetNm: 0 }, snapshot, active)).toThrow(/target/);
    expect(() => validateMetrics({ ...metric, skewNm: undefined }, snapshot, active)).toThrow(/actual path/);
    expect(() => validateCandidate({ status: 'idle', traces: [], vias: [], connections: [{ netId: routeNetId, fromPadId: snapshot.pads[0].id, toPadId: 'invented-pad' }] }, snapshot, routeNetId, { ...active, mode: 'differential' })).toThrow(/physical pad/);
  });
});
