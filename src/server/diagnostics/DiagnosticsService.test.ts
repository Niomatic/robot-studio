import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '@core/project';
import type { Issue } from '@core/types';
import type { ProjectStore } from '../store';
import { DiagnosticsService } from './DiagnosticsService';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const oldMarker: Issue = { severity: 'error', code: 'pcb.trace', boardId: 'PCB1', board: [43.73, 30], message: 'Old board copper violates clearance.' };
const quickIssue: Issue = { severity: 'info', code: 'project.quick', message: 'Current project quick result.' };
const fixture = () => Object.assign(new EventEmitter(), { project: createProject('First robot'), rev: 0, lookup: () => undefined }) as unknown as ProjectStore;
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('project-scoped diagnostic markers and agent feedback', () => {
  it('clears the old slow marker immediately and keeps it out of new quick results and feedback', async () => {
    vi.useFakeTimers();
    const store = fixture(), firstId = store.project.id, nextSlow = deferred<Issue[]>();
    const diagnostics = new DiagnosticsService(store, [{ id: 'quick', analyze: () => [quickIssue] }], [{ id: 'slow', analyze: (project) => project.id === firstId ? [oldMarker] : nextSlow.promise }]);
    await vi.advanceTimersByTimeAsync(60);
    expect(diagnostics.state.issues).toContainEqual(oldMarker);
    await diagnostics.feedback();
    const changed = vi.fn(); diagnostics.on('change', changed);
    store.project = createProject('H1 sample'); store.rev++; store.emit('project', 'open_sample');
    expect(changed).toHaveBeenCalledOnce();
    expect(diagnostics.state).toMatchObject({ pending: true, issues: [], log: [] });
    await vi.advanceTimersByTimeAsync(60);
    expect(diagnostics.state).toMatchObject({ pending: false, motionPending: true, issues: [quickIssue] });
    expect(diagnostics.state.log.flatMap((event) => event.resolved)).toEqual([]);
    expect(await diagnostics.feedback()).toMatchObject({ new_issues: [quickIssue], open: { errors: 0, warnings: 0, info: 1 } });
    expect(await diagnostics.feedback()).not.toHaveProperty('resolved');
    nextSlow.resolve([]); await vi.advanceTimersByTimeAsync(0);
    expect(diagnostics.state.issues).toEqual([quickIssue]);
  });

  it.each(['quick', 'slow'] as const)('discards a previous project’s running %s result even at the same revision', async (phase) => {
    vi.useFakeTimers();
    const store = fixture(), firstId = store.project.id, oldRun = deferred<Issue[]>(), nextSlow = deferred<Issue[]>();
    const diagnostics = new DiagnosticsService(store, [{ id: 'quick', analyze: (project) => project.id === firstId && phase === 'quick' ? oldRun.promise : [quickIssue] }], [{ id: 'slow', analyze: (project) => project.id === firstId ? oldRun.promise : nextSlow.promise }]);
    await vi.advanceTimersByTimeAsync(60);
    store.project = createProject('Other robot'); store.emit('project', 'test');
    const publications: Issue[][] = [];
    diagnostics.on('change', () => publications.push(diagnostics.state.issues));
    oldRun.resolve([oldMarker]); await vi.advanceTimersByTimeAsync(0);
    expect(diagnostics.state).toMatchObject({ pending: false, motionPending: true, issues: [quickIssue] });
    expect(publications.flat()).not.toContainEqual(oldMarker);
    nextSlow.resolve([]); await vi.advanceTimersByTimeAsync(0);
    expect(diagnostics.state).toMatchObject({ pending: false, motionPending: false, issues: [quickIssue] });
    expect(diagnostics.state.log.flatMap((event) => [...event.appeared, ...event.resolved])).not.toContainEqual(oldMarker);
  });

  it('retains the previous slow result while an edit of the same project is pending', async () => {
    vi.useFakeTimers();
    const store = fixture(), nextSlow = deferred<Issue[]>();
    let runs = 0;
    const diagnostics = new DiagnosticsService(store, [{ id: 'quick', analyze: () => [quickIssue] }], [{ id: 'slow', analyze: () => ++runs === 1 ? [oldMarker] : nextSlow.promise }]);
    await vi.advanceTimersByTimeAsync(60);
    store.rev++; store.emit('project', 'edit');
    expect(diagnostics.state).toMatchObject({ pending: true, issues: [oldMarker, quickIssue] });
    await vi.advanceTimersByTimeAsync(60);
    expect(diagnostics.state).toMatchObject({ pending: false, motionPending: true, issues: [oldMarker, quickIssue] });
    nextSlow.resolve([]); await vi.advanceTimersByTimeAsync(0);
    expect(diagnostics.state).toMatchObject({ motionPending: false, issues: [quickIssue] });
  });

  it('reruns a pending analyzer after a catalog update without a project revision change', async () => {
    vi.useFakeTimers();
    const store = fixture(), oldRun = deferred<Issue[]>();
    const analyze = vi.fn().mockImplementationOnce(() => oldRun.promise).mockImplementation(() => [quickIssue]);
    const diagnostics = new DiagnosticsService(store, [{ id: 'catalog-dependent', analyze }]);
    await vi.advanceTimersByTimeAsync(60);
    const revision = store.rev;
    store.emit('catalog');
    await vi.advanceTimersByTimeAsync(60);
    expect(store.rev).toBe(revision); expect(analyze).toHaveBeenCalledOnce();
    oldRun.resolve([oldMarker]); await vi.advanceTimersByTimeAsync(0);
    expect(analyze).toHaveBeenCalledTimes(2);
    expect(diagnostics.state).toMatchObject({ pending: false, motionPending: false, issues: [quickIssue] });
    expect(diagnostics.state.log.flatMap((event) => [...event.appeared, ...event.resolved])).not.toContainEqual(oldMarker);
  });
});
