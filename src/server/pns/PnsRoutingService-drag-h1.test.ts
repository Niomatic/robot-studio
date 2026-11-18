import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { ratsnest } from '@core/pcb';
import { currentPcbZoneFill } from '@core/pcbZones';
import type { Project } from '@core/types';
import { localEda } from '../eda/Eda';
import { nativeBoardDrc } from '../kicad/boardDrc';
import { ProjectStore } from '../store';
import { PnsRoutingService } from './PnsRoutingService';
import { locatePns } from './locator';
import { pnsSnapshot } from './snapshot';

function h1ControlRun(project: Project) {
  const via = project.pcb.vias.find(item => item.id === 'VI1')!;
  return project.pcb.traces.filter(item => item.netId === via.netId && item.layer === 'top' && item.points.length === 2 && item.points[0][1] === item.points[1][1])
    .sort((a, b) => Math.abs(b.points[0][0] - b.points[1][0]) - Math.abs(a.points[0][0] - a.points[1][0]))[0];
}

for (const kind of ['slide', 'drag'] as const) it(`checks actual H1 ${kind === 'slide' ? 'existing track Slide' : 'VI1 fanout Drag'}, native refill, zero opens and Undo`, async context => {
  if (!(await locatePns()).available) { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-h1-drag-')));
  store.openCopy(resolve('samples/hexapod'), 'test');
  // The refill these check is the one a board that rebuilds its regions after every change gets (brief 158).
  store.project.pcb.regionRebuild = 'auto';
  const service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project), rev = store.rev;
    const via = store.project.pcb.vias.find(item => item.id === 'VI1')!, trace = h1ControlRun(store.project);
    const at: [number, number] = kind === 'drag' ? [...via.at] : [(trace.points[0][0] + trace.points[1][0]) / 2, trace.points[0][1]];
    const to: [number, number] = [at[0], at[1] - .5];
    const start = await service.beginDrag({ projectId: store.project.id, boardId: 'PCB1', anchorId: kind === 'drag' ? 'VI1' : `${trace.id}:0`, at, layer: 'top', kind });
    const moved = await service.operation(start.sessionId, 'move', { at: to });
    expect(store.project).toEqual(before); expect(store.rev).toBe(rev);
    const result = await service.finish(start.sessionId, 'test');
    const evidence = resolve('.tools/verification'); mkdirSync(evidence, { recursive: true });
    writeFileSync(join(evidence, `pcb-drag-h1-${kind}.json`), JSON.stringify({ at, to, source: start.source, preview: moved.candidate, result, before: { traces: before.pcb.traces, vias: before.pcb.vias }, after: { traces: store.project.pcb.traces, vias: store.project.pcb.vias } }, null, 2));
    expect(result.problems).toEqual([]); expect(result.ok).toBe(true);
    expect(store.project.pcb.traces).not.toEqual(before.pcb.traces);
    // The ground stitching vias of brief 151 keep their mark and may come first; the routed via is the one without it.
    if (kind === 'drag') expect(store.project.pcb.vias.filter((item) => item.stitch === undefined).map((item) => item.at)).toEqual([to]);
    expect(store.project.pcb.placements).toEqual(before.pcb.placements);
    expect(currentPcbZoneFill(store.project, store.lookup, 'PCB1')).not.toBeNull();
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
    expect((await nativeBoardDrc(store.project, store.lookup, localEda)).findings).toEqual([]);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 120000);

it('checks sequential H1 VI1 Drag and its long control-run Slide before producing a reviewable sample copper result', async context => {
  if (!(await locatePns()).available) { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-h1-drag-combined-')));
  store.openCopy(resolve('samples/hexapod'), 'test');
  // The refill these check is the one a board that rebuilds its regions after every change gets (brief 158).
  store.project.pcb.regionRebuild = 'auto';
  const service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project), via = before.pcb.vias.find(item => item.id === 'VI1')!, originalSourceId = `${h1ControlRun(before).id}:0`;
    const viaTarget: [number, number] = [via.at[0], via.at[1] - .5];
    const first = await service.beginDrag({ boardId: 'PCB1', anchorId: via.id, at: via.at, layer: 'top', kind: 'drag' });
    await service.operation(first.sessionId, 'move', { at: viaTarget });
    const dragged = await service.finish(first.sessionId, 'test');
    expect(dragged.problems).toEqual([]); expect(dragged.ok).toBe(true);
    const afterDrag = structuredClone(store.project);
    // Native line assembly may retain any member's lineage; commits reindex canonical IDs.
    const track = h1ControlRun(store.project), index = store.project.pcb.traces.findIndex(item => item.id === track.id);
    expect(Math.abs(track.points[0][0] - track.points[1][0])).toBeGreaterThan(20);
    expect(dragged.candidate.traces[index].sourceId).toBeDefined();
    const at: [number, number] = [(track.points[0][0] + track.points[1][0]) / 2, track.points[0][1]];
    const target: [number, number] = [at[0], at[1] - .5];
    const second = await service.beginDrag({ boardId: 'PCB1', anchorId: `${track.id}:0`, at, layer: 'top', kind: 'slide' });
    await service.operation(second.sessionId, 'move', { at: target });
    const result = await service.finish(second.sessionId, 'test');
    expect(result.problems).toEqual([]); expect(result.ok).toBe(true);
    expect(currentPcbZoneFill(store.project, store.lookup, 'PCB1')).not.toBeNull();
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
    const findings = (await nativeBoardDrc(store.project, store.lookup, localEda)).findings;
    expect(findings).toEqual([]); expect(store.project.pcb.placements).toEqual(before.pcb.placements);
    const after = structuredClone(store.project), evidence = resolve('.tools/verification'); mkdirSync(evidence, { recursive: true });
    writeFileSync(join(evidence, 'pcb-drag-h1-source.json'), JSON.stringify(pnsSnapshot(before, store.lookup, 'PCB1')));
    writeFileSync(join(evidence, 'pcb-drag-h1-combined.json'), JSON.stringify({ operations: [{ kind: 'drag', anchorId: 'VI1', at: via.at, to: viaTarget }, { kind: 'slide', originalSourceId, assembledSourceId: dragged.candidate.traces[index].sourceId, anchorId: `${track.id}:0`, at, to: target }], source: first.source, result, findings, before: { traces: before.pcb.traces, vias: before.pcb.vias }, after: { traces: after.pcb.traces, vias: after.pcb.vias } }, null, 2));
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(afterDrag);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
    expect(store.redo('test')).toBe(true); expect(store.redo('test')).toBe(true); expect(store.project).toEqual(after);
  } finally { service.close(); store.flush(); }
}, 120000);
