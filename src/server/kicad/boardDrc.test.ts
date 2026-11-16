import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { BoardService } from '../board/BoardService';
import { BoardAnalyzer } from '../diagnostics/BoardAnalyzer';
import { localEda } from '../eda/Eda';
import { ProjectStore } from '../store';
import { KicadService } from './KicadService';
import { nativeDrcRules, nativeProject } from './board';
import { nativeBoardDrc } from './boardDrc';
import { electricalFixture, fixtureLookup } from './fixture';
import { locateKicad } from './locator';

function pairedFixture() {
  const project = electricalFixture(), def = project.customModules[0];
  def.geometry = { primitives: [] }; def.pins = [{ id: 'SIG', name: 'Signal', kind: 'passive' }];
  def.footprint = { width: .9, height: .9, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [.7, .7], drill: .3, shape: 'circle' }] };
  project.parts = ['P1', 'P2', 'N1', 'N2', 'F1', 'F2'].map((id) => ({ id, name: id, moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = ['P', 'N', 'F'].map((id) => ({ id, name: `${id} signal`, nodes: [1, 2].map((i) => ({ partId: `${id}${i}`, pinId: 'SIG' })) }));
  project.pcb.placements = Object.fromEntries(([[5, 10], [75, 10], [5, 11], [75, 11], [10, 8], [70, 8]] as [number, number][]).map(([x, y], index) => [project.parts[index].id, { x, y, rotation: 0, side: 'top' as const }]));
  project.pcb.traces = [
    { id: 'PT', netId: 'P', layer: 'top', width: .25, points: [[5, 10], [75, 10]] },
    { id: 'NT', netId: 'N', layer: 'top', width: .25, points: [[5, 11], [6, 10.4], [74, 10.4], [75, 11]] },
  ];
  project.pcb.routing = { pairs: [{ id: 'PAIR', name: 'Explicit', positiveNetId: 'P', negativeNetId: 'N', width: .25, gap: .15, viaGap: .1 }], lengthTargets: [], pairTargets: [] };
  return project;
}

it('exports a permissive absolute floor, global netclass clearance and only the saved pair exceptions', async () => {
  const project = pairedFixture(), lookup = fixtureLookup(project);
  const native = JSON.parse(await nativeProject(boardCircuit(project, lookup), project.pcb));
  expect(native.board.design_settings.rules.min_clearance).toBe(.1);
  expect(native.net_settings.classes.every((netClass: { clearance: number }) => netClass.clearance === .2)).toBe(true);
  const rules = nativeDrcRules(project.pcb, project.nets);
  expect(rules).toContain("'P signal'");
  expect(rules).toContain("'N signal'");
  expect(rules).not.toContain('F signal');
  expect(rules.match(/\(version 1\)/g)).toHaveLength(1);
});

it('checks an actual paired board with its saved names and scoped native rules', async (context) => {
  if ((await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const project = pairedFixture();
  const result = await nativeBoardDrc(project, fixtureLookup(project), localEda);
  expect(result.findings.some((finding) => /clearance/.test(finding.code))).toBe(false);
}, 60000);

it('applies escaped real net names and enforces via drill independently of smaller component drills', async (context) => {
  if ((await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const project = pairedFixture();
  project.nets[0].name = "P'quoted\\net";
  project.nets[1].name = 'N"quoted\\net';
  const lookup = fixtureLookup(project);
  expect((await nativeBoardDrc(project, lookup, localEda)).findings.some((finding) => /clearance/.test(finding.code))).toBe(false);
  project.pcb.vias = [{ id: 'undersized', netId: 'P', at: [30, 14], drill: .3, diameter: .8 }];
  const findings = (await nativeBoardDrc(project, lookup, localEda)).findings;
  expect(findings.some((finding) => finding.code === 'kicad.drc.drill_out_of_range' && finding.items.some((item) => /Via/.test(item.description)))).toBe(true);
  expect(findings.some((finding) => finding.code === 'kicad.drc.drill_out_of_range' && finding.items.some((item) => /pad/.test(item.description)))).toBe(false);
}, 60000);

it('keeps whole-board diagnostics, cache invalidation and portable output consistent with tight paired routing', async (context) => {
  if ((await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const folder = mkdtempSync(join(tmpdir(), 'robot-pair-board-check-'));
  const store = new ProjectStore(join(folder, 'data'));
  store.project = pairedFixture();
  const lookup = fixtureLookup(store.project), board = new BoardService(store, localEda, join(folder, 'exports'));
  const analyzer = new BoardAnalyzer(board), kicad = new KicadService(store, localEda, join(folder, 'exports'));
  try {
    expect((await localEda.check(boardCircuit(store.project, lookup), store.project.pcb)).length).toBeGreaterThan(0);
    expect(await board.check()).toEqual([]);
    expect(await analyzer.analyze(store.project, lookup)).toEqual([]);
    store.project.pcb.routing!.pairs[0].gap = .2;
    expect((await board.check()).some((finding) => /clearance/.test(finding.kind))).toBe(true);
    store.project.pcb.routing!.pairs[0].gap = .15;
    expect(await board.check()).toEqual([]);

    store.project.pcb.traces.push({ id: 'dangling', netId: 'P', layer: 'top', width: .25, points: [[50, 10], [50, 7]] });
    expect((await board.check()).some((finding) => /dangling endpoint/.test(finding.message))).toBe(true);
    store.project.pcb.traces.pop();
    store.project.pcb.traces.push({ id: 'FT', netId: 'F', layer: 'top', width: .25, points: [[10, 8], [10, 9.57], [70, 9.57], [70, 8]] });
    const issues = await analyzer.analyze(store.project, lookup);
    expect(issues.some((issue) => issue.code === 'pcb.kicad.drc.clearance' && issue.severity === 'error' && issue.boardId === 'PCB1')).toBe(true);
    store.project.pcb.traces.pop();

    const exported = await board.exportKicad();
    const sidecar = readFileSync(join(exported.projectPath, '..', 'robot.kicad_dru'), 'utf8');
    expect(sidecar).toContain("'P signal'");
    expect(sidecar).toContain('(min 0.15mm)');
    expect(JSON.parse(readFileSync(exported.projectPath, 'utf8')).net_settings.classes[0].clearance).toBe(.2);
    const job = kicad.startCheck('drc');
    await vi.waitFor(() => expect(kicad.job(job.id).status).not.toBe('running'), { timeout: 60000, interval: 100 });
    const checked = kicad.job(job.id);
    expect(checked.status, checked.error).toBe('completed');
    expect(readFileSync(join(checked.folder, 'robot.kicad_dru'), 'utf8')).toBe(sidecar);
    expect((checked.result as { findings: { code: string }[] }).findings.some((finding) => /clearance/.test(finding.code))).toBe(false);
  } finally { kicad.close(); store.flush(); }
}, 120000);
