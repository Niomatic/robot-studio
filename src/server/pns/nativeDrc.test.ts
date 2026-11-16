import { expect, it } from 'vitest';
import { localEda } from '../eda/Eda';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { locateKicad } from '../kicad/locator';
import type { KicadFinding } from '../kicad/report';
import { addedNativeFindings, nativeRouteDrc } from './nativeDrc';

const finding = (code: string, uuid: string, at: [number, number] = [100, 90]): KicadFinding => ({ code: `kicad.drc.${code}`, severity: 'error', excluded: false, parts: [], nets: [], message: 'Physical rule violation', items: [{ uuid, description: 'Track SIGNAL on F.Cu', at }] });

it('compares native physical findings independent of generated UUIDs without hiding duplicates or exclusions', () => {
  const old = finding('clearance', 'old'), renamed = finding('clearance', 'new');
  expect(addedNativeFindings([old], [renamed], [80, 70])).toEqual([]);
  expect(addedNativeFindings([old], [renamed, { ...renamed, excluded: true }], [80, 70])).toEqual([{ kind: 'kicad.drc.clearance', message: 'Physical rule violation', at: [20, 20] }]);
  expect(addedNativeFindings([], [finding('unconnected_items', 'open'), finding('track_dangling', 'actual-native-dangling'), finding('dangling_track', 'dangling'), finding('silk_overlap', 'style')], [0, 0])).toEqual([]);
  expect(addedNativeFindings([], [finding('unknown_new_rule', 'unknown')], [0, 0])).toHaveLength(1);
});

it('runs the actual pinned CLI on unchanged copper and a new foreign-pad short in private snapshot files', async (context) => {
  const cli = await locateKicad(); if (cli.version !== '10.0.8') { context.skip(); return; }
  const before = electricalFixture(), lookup = fixtureLookup(before), after = structuredClone(before);
  expect(await nativeRouteDrc(before, before, lookup, localEda)).toEqual([]);
  after.pcb.traces[0].points = [[20, 20], [20, 17.46], [40, 20]];
  const problems = await nativeRouteDrc(before, after, lookup, localEda);
  expect(problems.some((problem) => /short|clearance/i.test(problem.kind))).toBe(true);
  expect(problems.some((problem) => problem.at && problem.at[0] >= 0 && problem.at[0] <= before.pcb.width)).toBe(true);
}, 60000);
