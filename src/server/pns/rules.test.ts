import { expect, it } from 'vitest';
import { localEda } from '../eda/Eda';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { locateKicad } from '../kicad/locator';
import { nativeRouteDrc } from './nativeDrc';
import { nativePairDrcRules } from './rules';

function fixture() {
  const project = electricalFixture(), def = project.customModules[0];
  def.geometry = { primitives: [] }; def.pins = [{ id: 'SIG', name: 'Signal', kind: 'passive' }];
  def.footprint = { width: .9, height: .9, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [.7, .7], drill: .3, shape: 'circle' }] };
  project.parts = ['P1', 'P2', 'N1', 'N2', 'F1', 'F2'].map((id) => ({ id, name: id, moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = ['P', 'N', 'F'].map((id) => ({ id, name: `${id} signal`, nodes: [1, 2].map((i) => ({ partId: `${id}${i}`, pinId: 'SIG' })) }));
  project.pcb.placements = Object.fromEntries(([[5, 10], [75, 10], [5, 11], [75, 11], [10, 8], [70, 8]] as [number, number][]).map(([x, y], index) => [project.parts[index].id, { x, y, rotation: 0, side: 'top' as const }]));
  project.pcb.traces = [];
  project.pcb.routing = { pairs: [{ id: 'PAIR', name: 'Explicit', positiveNetId: 'P', negativeNetId: 'N', width: .25, gap: .15, viaGap: .1 }], lengthTargets: [], pairTargets: [] };
  return project;
}

it('scopes symmetric copper and either-side via rules, escapes real names and never increases breakout clearance', () => {
  const project = fixture();
  project.nets[0].name = "P'quoted\\net";
  const rules = nativePairDrcRules(project);
  expect(rules).toContain('A.Type == \'Via\' || B.Type == \'Via\'');
  expect(rules).toContain('(min 0.15mm)'); expect(rules).toContain('(min 0.1mm)');
  expect(rules).toContain("P\\\\'quoted\\\\net");
  project.pcb.routing!.pairs[0].gap = .75;
  expect(nativePairDrcRules(project)).toContain('(min 0.2mm)');
  project.nets[2].name = project.nets[0].name.toLowerCase();
  expect(() => nativePairDrcRules(project)).toThrow(/ambiguous name/);
  project.nets[2].name = 'Foreign'; project.nets[0].name = 'Trailing\\';
  expect(() => nativePairDrcRules(project)).toThrow(/ends in a backslash/);
});

it('accepts an actual .15mm paired gap and still rejects an unrelated .18mm gap through scoped native rules', async (context) => {
  if ((await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const before = fixture(), after = structuredClone(before), lookup = fixtureLookup(before);
  after.pcb.traces = [
    { id: 'PT', netId: 'P', layer: 'top', width: .25, points: [[5, 10], [75, 10]] },
    { id: 'NT', netId: 'N', layer: 'top', width: .25, points: [[5, 11], [6, 10.4], [74, 10.4], [75, 11]] },
  ];
  expect(await nativeRouteDrc(before, after, lookup, localEda)).toEqual([]);
  for (const project of [before, after]) { project.nets[0].name = "P'quoted\\net"; project.nets[1].name = 'N "quoted" signal'; }
  expect(await nativeRouteDrc(before, after, lookup, localEda)).toEqual([]);
  for (const project of [before, after]) { project.nets[0].name = 'P*?'; project.nets[1].name = 'N signal'; project.nets[2].name = 'P_FOREIGN'; }
  before.pcb.traces = [{ id: 'FT', netId: 'F', layer: 'top', width: .25, points: [[10, 8], [10, 9.57], [70, 9.57], [70, 8]] }];
  after.pcb.traces.push(...before.pcb.traces);
  const problems = await nativeRouteDrc(before, after, lookup, localEda);
  expect(problems.some((problem) => /clearance/.test(problem.kind))).toBe(true);
  // This foreign name would match P*? if the pair literal were accidentally treated as a glob.
  before.pcb.traces[0].points = [[10, 10.83], [70, 10.83]];
  after.pcb.traces[after.pcb.traces.length - 1] = structuredClone(before.pcb.traces[0]);
  expect((await nativeRouteDrc(before, after, lookup, localEda)).some((problem) => /clearance/.test(problem.kind))).toBe(true);
}, 60000);
