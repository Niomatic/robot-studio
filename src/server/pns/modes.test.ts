import { expect, it } from 'vitest';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { pnsSnapshot } from './snapshot';
import { resolvePnsMode, resolveTuning } from './modes';
import { normalizePcbNetClasses } from '@core/pcbNetClasses';

it('requires explicit saved pair identity, both placed members and real trace anchors for tuning', () => {
  const project = electricalFixture(), snapshot = pnsSnapshot(project, fixtureLookup(project));
  project.nets.push({ id: 'OTHER', name: 'Unplaced signal', nodes: [] });
  project.pcb.routing = { pairs: [{ id: 'PAIR', name: 'Explicit', positiveNetId: project.nets[0].id, negativeNetId: 'OTHER', width: .5, gap: .2, viaGap: .2 }], lengthTargets: [{ netId: project.nets[0].id, target: 50, tolerance: .05 }], pairTargets: [] };
  expect(resolvePnsMode(project, snapshot, { netId: project.nets[0].id })).toMatchObject({ mode: 'single' });
  expect(() => resolvePnsMode(project, snapshot, { netId: project.nets[0].id, mode: 'differential', pairId: 'PAIR' })).toThrow(/placed/);
  expect(() => resolvePnsMode(project, snapshot, { netId: project.nets[0].id, mode: 'tune-length', anchorId: snapshot.pads[0].id })).toThrow(/existing trace/);
  expect(resolvePnsMode(project, snapshot, { netId: project.nets[0].id, mode: 'tune-length', anchorId: snapshot.traces[0].id })).toMatchObject({ widthNm: 250_000, tuning: { targetNm: 50_000_000, toleranceNm: 50_000 } });
});

it('keeps class minimum, preferred and maximum distinct in snapshots and active width selection', () => {
  const project = electricalFixture();
  project.pcb.netClasses = normalizePcbNetClasses({ classes: [{ id: 'signal', name: 'Signal class', trackWidth: .4, minWidth: .2, maxWidth: .6, clearance: .15, viaDrill: .2, viaDiameter: .6 }], assignments: [{ netId: project.nets[0].id, classId: 'signal' }] });
  const snapshot = pnsSnapshot(project, fixtureLookup(project)), netId = project.nets[0].id;
  expect(snapshot.nets[0]).toMatchObject({ minWidthNm: 200000, preferredWidthNm: 400000, maxWidthNm: 600000, clearanceNm: 150000, viaDrillNm: 200000, viaDiameterNm: 600000 });
  expect(resolvePnsMode(project, snapshot, { netId }).widthNm).toBe(400000);
  expect(resolvePnsMode(project, snapshot, { netId, width: .3 }).widthNm).toBe(300000);
  expect(() => resolvePnsMode(project, snapshot, { netId, width: .7 })).toThrow(/maximum/);
});

it('retains signed P-minus-N skew targets, supports native long path lengths and rejects unsafe native shape bounds', () => {
  expect(resolveTuning('tune-skew', { target: -2 })).toMatchObject({ targetNm: -2_000_000 });
  expect(resolveTuning('tune-length', { target: 3000 })).toMatchObject({ targetNm: 3_000_000_000 });
  expect(() => resolveTuning('tune-length', { target: -1 })).toThrow(/negative/);
  expect(() => resolveTuning('tune-skew', { target: 2147.48, tolerance: 1 })).toThrow(/signed 32/);
  expect(() => resolveTuning('tune-length', { target: 20, minAmplitude: 3, maxAmplitude: 2 })).toThrow(/Maximum/);
});
