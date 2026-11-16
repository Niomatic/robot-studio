import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { CircuitElement } from '@core/boardCircuit';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import { localEda, type EdaApi } from '../eda/Eda';
import { PNS_SOURCE_COMMIT, PNS_VERSION } from './locator';
import type { PnsCandidate, PnsPoint, PnsSnapshot, PnsTuning } from './contract';
import { PnsRoutingService, type PnsEngine } from './PnsRoutingService';
import type { PnsOperation } from './PnsProcess';
import type { NativeRouteDrc } from './nativeDrc';

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }
class FakeEngine implements PnsEngine {
  calls: { method: PnsOperation; params: any }[] = [];
  state: PnsCandidate = { status: 'idle', traces: [], vias: [] };
  snapshot!: PnsSnapshot;
  start!: { netId: string; layer: 'top'; widthNm: number; atNm: PnsPoint };
  closed = 0;
  sourceCommit = PNS_SOURCE_COMMIT;
  blocked = false;
  rejectFix = false;
  checkpoint?: { state: PnsCandidate; start: FakeEngine['start'] };
  onFix?: (state: PnsCandidate) => void;
  async call<T>(method: PnsOperation, params?: any): Promise<T> {
    this.calls.push({ method, params: structuredClone(params) });
    if (method === 'init') { this.snapshot = structuredClone(params.snapshot); this.state = { status: 'idle', traces: this.snapshot.traces, vias: this.snapshot.vias }; }
    if (method === 'start') { this.start = structuredClone(params); this.state.status = 'routing'; }
    if (method === 'move') this.state.status = 'routing';
    if (method === 'configure') this.start.widthNm = params.widthNm;
    if (method === 'checkpoint') this.checkpoint = structuredClone({ state: this.state, start: this.start });
    if (method === 'restore') { this.state = structuredClone(this.checkpoint!.state); this.start = structuredClone(this.checkpoint!.start); }
    if (method === 'fix' && params.finish) {
      if (this.rejectFix) throw new Error('KiCad rejected the final route geometry');
      this.state.status = this.blocked ? 'blocked' : 'idle';
      this.state.traces = [...this.snapshot.traces, { id: 'new', netId: this.start.netId, layer: this.start.layer, widthNm: this.start.widthNm, pointsNm: [this.start.atNm, params.atNm] }];
      this.onFix?.(this.state);
    }
    return structuredClone({ engine: 'kicad-pns', version: PNS_VERSION, sourceCommit: this.sourceCommit, state: this.state }) as T;
  }
  close() { this.closed++; }
}

function fixture(options: { connected?: boolean; eda?: EdaApi; nativeDrc?: NativeRouteDrc } = {}) {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-pns-session-'))); store.project = electricalFixture();
  if (!options.connected) store.project.pcb.traces = [];
  const engines: FakeEngine[] = [];
  const geometry = vi.fn(async (_circuit: CircuitElement[]) => []);
  const eda = options.eda ?? { ...localEda, checkGeometry: geometry };
  const nativeDrc = vi.fn<NativeRouteDrc>(options.nativeDrc ?? (async () => []));
  const service = new PnsRoutingService(store, eda, { createProcess: () => { const engine = new FakeEngine(); engines.push(engine); return engine; }, nativeDrc });
  const args = { projectId: store.project.id, boardId: 'PCB1', netId: store.project.nets[0].id, at: [20, 20] as [number, number], layer: 'top' as const, anchorId: `${store.project.parts[0].id}.SIG` };
  return { store, engines, service, args, geometry, nativeDrc, close: () => { service.close(); store.flush(); } };
}

describe('native routing service with an injected protocol engine', () => {
  it('remeasures exact rounded copper in a fresh helper and refuses a pre-round tuned label', async () => {
    const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-pns-rounding-gate-'))); store.project = electricalFixture();
    const calls: { method: PnsOperation; params: any }[][] = [];
    class TuningEngine extends FakeEngine {
      tuning?: PnsTuning;
      constructor() { super(); calls.push(this.calls); }
      async call<T>(method: PnsOperation, params?: any): Promise<T> {
        if (method === 'start') this.tuning = params.tuning;
        if (method === 'fix') this.onFix = (state) => { state.traces = [{ id: 'tuned', sourceId: 'TR1:0', netId: store.project.nets[0].id, layer: 'top', widthNm: 250_000, pointsNm: [[20_000_000, 20_000_000], [40_000_444, 20_000_000]] }]; };
        let reply: any;
        if (method === 'measure') {
          this.calls.push({ method, params: structuredClone(params) }); this.tuning = params.tuning;
          reply = { engine: 'kicad-pns', version: PNS_VERSION, sourceCommit: PNS_SOURCE_COMMIT, state: { status: 'idle', traces: params.snapshot.traces, vias: params.snapshot.vias } };
        } else reply = await super.call(method, params);
        reply.capabilities = ['single', 'tune-length'];
        if (this.tuning) reply.state.metrics = { mode: 'tune-length', lengthNm: method === 'measure' ? 20_000_000 : 20_000_444, targetNm: this.tuning.targetNm, toleranceNm: this.tuning.toleranceNm, tuningStatus: method === 'measure' ? 'too-short' : 'tuned' };
        return reply as T;
      }
    }
    const gate = vi.fn(async () => []), service = new PnsRoutingService(store, { ...localEda, checkGeometry: async () => [] }, { createProcess: () => new TuningEngine(), nativeDrc: gate });
    try {
      const before = structuredClone(store.project), revision = store.rev;
      const session = await service.begin({ boardId: 'PCB1', netId: store.project.nets[0].id, mode: 'tune-length', at: [25, 20], anchorId: 'TR1:0', layer: 'top', tuning: { target: 20.000444, tolerance: .000001 } });
      const failed = await service.finish(session.sessionId);
      expect(failed).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'pns_tuning_target' }], candidate: { status: 'routing' } });
      expect(calls).toHaveLength(2);
      expect(calls[1].map((call) => call.method)).toEqual(['hello', 'measure']);
      expect(calls[1][1].params.snapshot.traces[0].pointsNm).toEqual([[20_000_000, 20_000_000], [40_000_000, 20_000_000]]);
      expect(gate).not.toHaveBeenCalled(); expect(store.project).toEqual(before); expect(store.rev).toBe(revision);
    } finally { service.close(); store.flush(); }
  });

  it('rejects an old pinned helper that does not actually advertise the requested advanced placer', async () => {
    const t = fixture({ connected: true });
    try {
      const before = structuredClone(t.store.project), revision = t.store.rev;
      await expect(t.service.begin({ ...t.args, mode: 'tune-length', anchorId: 'TR1:0', tuning: { target: 30 } })).rejects.toThrow(/does not support tune-length/);
      expect(t.engines[0].calls.some((call) => call.method === 'start')).toBe(false);
      expect(t.engines[0].closed).toBeGreaterThan(0); expect(t.store.project).toEqual(before); expect(t.store.rev).toBe(revision);
    } finally { t.close(); }
  });

  it('rejects an explicit differential angle unsupported by the actual upstream placer', async () => {
    const t = fixture();
    try {
      await expect(t.service.begin({ ...t.args, mode: 'differential', angle: 'free' })).rejects.toThrow(/45-degree/);
      expect(t.engines).toHaveLength(0);
    } finally { t.close(); }
  });

  it('invalidates an active native draft when saved routing targets change without a revision event', async () => {
    const t = fixture();
    try {
      const session = await t.service.begin(t.args);
      t.store.project.pcb.routing = { pairs: [], lengthTargets: [{ netId: t.args.netId, target: 40, tolerance: .1 }], pairTargets: [] };
      await expect(t.service.operation(session.sessionId, 'move', { at: [40, 20] })).rejects.toThrow(/design changed/);
      expect(t.engines[0].closed).toBeGreaterThan(0);
    } finally { t.close(); }
  });
  it('keeps preview private, converts public millimetres and commits all copper as one Undo', async () => {
    const t = fixture();
    try {
      const before = structuredClone(t.store.project), revision = t.store.rev;
      const session = await t.service.begin(t.args);
      expect(t.engines[0].calls.find((call) => call.method === 'start')!.params).toMatchObject({ atNm: [20_000_000, 20_000_000], anchorId: `pad:${t.args.anchorId}`, widthNm: 250_000, behavior: 'shove', angle: '45' });
      await t.service.operation(session.sessionId, 'move', { at: [40.000444, 20] });
      expect(t.store.project).toEqual(before); expect(t.store.rev).toBe(revision);
      const result = await t.service.finish(session.sessionId, 'mcp');
      expect(result).toMatchObject({ ok: true, stale: false, problems: [], candidate: { traces: [{ points: [[20, 20], [40, 20]] }] } });
      expect(t.store.project.pcb.traces[0].points).toEqual([[20, 20], [40, 20]]);
      expect(t.nativeDrc.mock.calls[0][1].pcb.traces[0].points[1]).toEqual([40, 20]);
      expect(t.store.rev).toBe(revision + 1); expect(t.engines[0].closed).toBeGreaterThan(0);
      expect(t.store.undo('test')).toBe(true); expect(t.store.project).toEqual(before);
    } finally { t.close(); }
  });

  it('keeps a blocked or failed-check session available for correction', async () => {
    const gate = vi.fn().mockResolvedValueOnce([{ kind: 'kicad.drc.clearance', message: 'Real geometric failure', at: [30, 20] }]).mockResolvedValue([]);
    const t = fixture({ nativeDrc: gate });
    try {
      const session = await t.service.begin(t.args), revision = t.store.rev;
      await t.service.operation(session.sessionId, 'move', { at: [40, 20] });
      t.engines[0].blocked = true;
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'pns_blocked' }] });
      expect(gate).not.toHaveBeenCalled(); expect(t.engines[0].closed).toBe(0);
      t.engines[0].blocked = false;
      await t.service.operation(session.sessionId, 'move', { at: [40, 20] });
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'kicad.drc.clearance' }] });
      expect(t.store.rev).toBe(revision); expect(t.engines[0].closed).toBe(0);
      expect((await t.service.operation(session.sessionId, 'move', { at: [40, 20] })).candidate.status).toBe('routing');
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: true, stale: false });
    } finally { t.close(); }
  });

  it('rejects a native replacement that breaks an existing connected pad group', async () => {
    const t = fixture({ connected: true });
    try {
      const before = structuredClone(t.store.project), session = await t.service.begin(t.args);
      await t.service.operation(session.sessionId, 'move', { at: [25, 20] });
      t.engines[0].onFix = (state) => { state.traces = state.traces.filter((trace) => trace.sourceId === undefined); };
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'pns_connectivity' }] });
      expect(t.geometry).not.toHaveBeenCalled(); expect(t.nativeDrc).not.toHaveBeenCalled(); expect(t.store.project).toEqual(before);
    } finally { t.close(); }
  });

  it('requires an explicit pad finish to connect the intended pair instead of accepting a no-op', async () => {
    const t = fixture();
    try {
      const before = structuredClone(t.store.project), session = await t.service.begin(t.args);
      await t.service.operation(session.sessionId, 'move', { at: [40, 20], anchorId: `${t.store.project.parts[1].id}.SIG` });
      t.engines[0].onFix = (state) => { state.traces = []; };
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'pns_endpoint' }], candidate: { status: 'routing' } });
      expect(t.store.project).toEqual(before); expect(t.geometry).not.toHaveBeenCalled(); expect(t.nativeDrc).not.toHaveBeenCalled();
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: false, problems: [{ kind: 'pns_endpoint' }] });
    } finally { t.close(); }
  });

  it('allows a deliberate free Enter stub while the net still has open connections', async () => {
    const t = fixture();
    try {
      const session = await t.service.begin(t.args);
      await t.service.operation(session.sessionId, 'move', { at: [25, 20] });
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: true });
      expect(t.store.project.pcb.traces[0].points).toEqual([[20, 20], [25, 20]]);
    } finally { t.close(); }
  });

  it('retains the native session when KiCad rejects a final fix before validation', async () => {
    const t = fixture();
    try {
      const session = await t.service.begin(t.args);
      await t.service.operation(session.sessionId, 'move', { at: [40, 20] });
      t.engines[0].rejectFix = true;
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'pns_check', message: 'KiCad rejected the final route geometry' }] });
      expect(t.engines[0].closed).toBe(0); expect(t.store.project.pcb.traces).toEqual([]);
      t.engines[0].rejectFix = false;
      await t.service.operation(session.sessionId, 'move', { at: [40, 20] });
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: true });
    } finally { t.close(); }
  });

  it.each(['project', 'catalog', 'cancel'] as const)('cannot commit after %s changes during the native check', async (change) => {
    const started = deferred<void>(), release = deferred<[]>();
    const t = fixture({ nativeDrc: async () => { started.resolve(); return release.promise; } });
    try {
      const session = await t.service.begin(t.args);
      await t.service.operation(session.sessionId, 'move', { at: [40, 20] });
      const finishing = t.service.finish(session.sessionId); await started.promise;
      if (change === 'project') t.store.dispatch({ type: 'pcb.trace.add', net: 'SIGNAL', width: .25, points: [[20, 20], [25, 20]] }, 'other');
      if (change === 'catalog') { t.store.project.customModules[0].description = 'Changed shared definition'; t.store.emit('catalog'); }
      if (change === 'cancel') t.service.cancel(session.sessionId);
      const before = structuredClone(t.store.project), revision = t.store.rev;
      release.resolve([]);
      expect(await finishing).toMatchObject({ ok: false, stale: true });
      expect(t.store.project).toEqual(before); expect(t.store.rev).toBe(revision); expect(t.engines[0].closed).toBeGreaterThan(0);
    } finally { release.resolve([]); t.close(); }
  });

  it('checks local geometry first and refuses dimensions that become invalid after rounding', async () => {
    const t = fixture();
    try {
      t.store.project.pcb.rules = { signalWidth: .2504 };
      const before = structuredClone(t.store.project), session = await t.service.begin(t.args);
      await t.service.operation(session.sessionId, 'move', { at: [40, 20] });
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'pns_check', message: expect.stringMatching(/minimum width/) }] });
      expect(t.geometry).not.toHaveBeenCalled(); expect(t.nativeDrc).not.toHaveBeenCalled(); expect(t.store.project).toEqual(before);
    } finally { t.close(); }
  });

  it('does not mistake native serialization of an existing faulty polyline for new local faults', async () => {
    const t = fixture({ eda: localEda });
    try {
      t.store.project.pcb.traces.push({ id: 'preexisting', netId: t.args.netId, layer: 'top', width: .25, points: [[20, .2], [30, .2], [40, .2]] });
      const session = await t.service.begin({ ...t.args, layer: 'bottom' });
      await t.service.operation(session.sessionId, 'move', { at: [40, 30] });
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: true, stale: false, problems: [] });
    } finally { t.close(); }
  });

  it('rejects trace anchors on another copper layer while keeping through-hole pads accessible', async () => {
    const t = fixture({ connected: true });
    try {
      const before = structuredClone(t.store.project);
      await expect(t.service.begin({ ...t.args, layer: 'bottom', anchorId: 'TR1:0' })).rejects.toThrow(/another copper layer/);
      expect(t.engines[0].closed).toBeGreaterThan(0);
      const session = await t.service.begin(t.args);
      await t.service.operation(session.sessionId, 'via', { layer: 'bottom' });
      await expect(t.service.operation(session.sessionId, 'move', { at: [30, 20], anchorId: 'TR1:0' })).rejects.toThrow(/another copper layer/);
      await expect(t.service.operation(session.sessionId, 'move', { at: [40, 20], anchorId: `${t.store.project.parts[1].id}.SIG` })).resolves.toHaveProperty('sessionId', session.sessionId);
      expect(t.store.project).toEqual(before);
    } finally { t.close(); }
  });

  it('accepts current native IDs for fixed routing-net copper', async () => {
    const t = fixture();
    try {
      const session = await t.service.begin(t.args), engine = t.engines[0];
      engine.state.traces.push({ id: 'pns:123', netId: t.args.netId, layer: 'top', widthNm: 250_000, pointsNm: [[20_000_000, 20_000_000], [30_000_000, 20_000_000]] });
      await t.service.operation(session.sessionId, 'move', { at: [35, 20] });
      await t.service.operation(session.sessionId, 'move', { at: [30, 20], anchorId: 'pns:123' });
      expect(engine.calls.at(-1)!.params.anchorId).toBe('pns:123');
    } finally { t.close(); }
  });

  it('retries a failed local baseline check without ending the session', async () => {
    let attempts = 0;
    const eda: EdaApi = { ...localEda, checkGeometry: async () => { if (++attempts === 1) throw new Error('Temporary EDA worker failure'); return []; } };
    const t = fixture({ eda });
    try {
      const session = await t.service.begin(t.args);
      await t.service.operation(session.sessionId, 'move', { at: [40, 20] });
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: false, stale: false, problems: [{ message: 'Temporary EDA worker failure' }] });
      expect(t.engines[0].closed).toBe(0);
      expect(await t.service.finish(session.sessionId)).toMatchObject({ ok: true });
    } finally { t.close(); }
  });

  it('closes unverified engines and bounds active sessions and their lifetime', async () => {
    const t = fixture();
    try {
      const sessions = await Promise.all(Array.from({ length: 4 }, () => t.service.begin(t.args)));
      await expect(t.service.begin(t.args)).rejects.toThrow(/Four native/);
      t.service.cancel(sessions[0].sessionId);
      const later = await t.service.begin(t.args);
      t.engines[4].sourceCommit = 'unverified';
      await expect(t.service.operation(later.sessionId, 'move', { at: [30, 20] })).rejects.toThrow(/unverified engine/);
      expect(t.engines[4].closed).toBeGreaterThan(0);
      vi.useFakeTimers(); vi.setSystemTime(Date.now() + 300001);
      expect(() => t.service.cancel(sessions[1].sessionId)).toThrow(/session has ended/);
      expect(t.engines[1].closed).toBeGreaterThan(0);
    } finally { vi.useRealTimers(); t.close(); }
  });
});
