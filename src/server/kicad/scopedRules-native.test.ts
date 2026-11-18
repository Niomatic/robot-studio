import { expect, it } from 'vitest';
import { applyCommand } from '@core/commands';
import type { Project } from '@core/types';
import { localEda } from '../eda/Eda';
import { nativeBoardDrc } from './boardDrc';
import { nativeDrcRules } from './board';
import { electricalFixture, fixtureLookup } from './fixture';
import { locateKicad } from './locator';

it('native KiCad enforces scoped rules: an area, some nets, two net classes — and only where they are scoped (brief 159)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported) { context.skip(); return; }
  const fixture = electricalFixture(), lookup = fixtureLookup(fixture);
  const run = (project: Project, command: unknown) => applyCommand(project, command as never, lookup).project;
  const clearance = async (project: Project) => (await nativeBoardDrc(project, lookup, localEda)).findings.filter((finding) => /clearance/.test(finding.code) && !/edge/.test(finding.code));
  // The signal track passes 1.5 mm from the unused pad of the left header: clean at the board's 0.2 mm.
  expect(await clearance(fixture)).toEqual([]);
  const signal = fixture.nets.find((net) => net.name === 'SIGNAL')!.id;
  const around = run(fixture, { type: 'pcb.rule.set', rule: { id: 'HV', name: 'High voltage side', scope: { kind: 'area', polygon: [[14, 14], [26, 14], [26, 26], [14, 26]] }, clearance: 2 } });
  expect(nativeDrcRules(around.pcb, around.nets)).toMatch(/A\.intersectsArea\('RS_RULE_HV'\)/);
  expect((await clearance(around)).length).toBeGreaterThan(0);
  // The same rule over an empty corner of the board asks nothing of the copper.
  const elsewhere = run(fixture, { type: 'pcb.rule.set', rule: { id: 'HV', name: 'High voltage side', scope: { kind: 'area', polygon: [[50, 30], [58, 30], [58, 38], [50, 38]] }, clearance: 2 } });
  expect(await clearance(elsewhere)).toEqual([]);
  const onNet = run(fixture, { type: 'pcb.rule.set', rule: { id: 'SIG', name: 'Signal kept apart', scope: { kind: 'nets', nets: [signal] }, clearance: 2 } });
  expect((await clearance(onNet)).length).toBeGreaterThan(0);
  // Two net classes: KiCad reads the rule (its syntax is checked by loading it) and the board stays clean where it applies to nothing near.
  const classes = run(fixture, { type: 'pcb.configure', configuration: { netClasses: { classes: [{ id: 'fast', name: 'Fast', trackWidth: .25, minWidth: .2, maxWidth: 1, clearance: .2 }, { id: 'power', name: 'Power', trackWidth: .5, minWidth: .3, maxWidth: 2, clearance: .2 }], assignments: [{ netId: signal, classId: 'fast' }] } } });
  const between = run(classes, { type: 'pcb.rule.set', rule: { id: 'FP', name: 'Fast from power', scope: { kind: 'classes', a: 'fast', b: 'power' }, clearance: 1 } });
  expect(nativeDrcRules(between.pcb, between.nets)).toMatch(/A\.hasNetclass\('Fast'\) && B\.hasNetclass\('Power'\)/);
  // KiCad drops its whole rules file, silently, when it cannot read one rule: with every kind of scope in one file, the
  // area's rule must still be enforced — so each of them was read.
  let all = run(between, { type: 'pcb.rule.set', rule: { id: 'SIG', name: 'Signal kept apart', scope: { kind: 'nets', nets: [signal] }, clearance: .3 } });
  all = run(all, { type: 'pcb.rule.set', rule: { id: 'INNER', name: "Outer \"layers\" only", scope: { kind: 'layers', layers: ['top', 'bottom'] }, trackWidth: { min: .2, max: 3 } } });
  all = run(all, { type: 'pcb.rule.set', rule: { id: 'HV', name: 'High voltage side', scope: { kind: 'area', polygon: [[14, 14], [26, 14], [26, 26], [14, 26]], layers: ['top'] }, clearance: 2 } });
  expect((await clearance(all)).some((finding) => /HV/.test(finding.message))).toBe(true);
}, 300_000);
