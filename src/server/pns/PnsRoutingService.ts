import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { boardById, projectForBoard } from '@core/boards';
import { boardCircuit, type DrcFinding } from '@core/boardCircuit';
import { PCB_COPPER_LAYERS, pcbConfiguration } from '@core/pcbConfiguration';
import type { NativeCopperGesture, NativeRouterStatus } from '@core/pcbNativeRouting';
import { catalogIdentity, designSnapshot, type DesignSnapshot } from '../kicad/snapshot';
import type { EdaApi } from '../eda/Eda';
import type { GeometryFinding } from '../eda/geometryFindings';
import { addedRouteFindings } from '../board/routePath';
import type { ProjectStore } from '../store';
import { pointToNm, toNm, type PnsActiveRoute, type PnsPoint, type PnsSnapshot, type ValidatedPnsCandidate } from './contract';
import { preparePnsCommit, segmentedPnsBoard } from './commit';
import { nativeRouteDrc, warmNativeBaseline, type NativeRouteDrc } from './nativeDrc';
import { Jobs } from '../jobs/Jobs';
import { locatePns, PNS_SOURCE_COMMIT, PNS_VERSION } from './locator';
import { PnsProcess, type PnsOperation } from './PnsProcess';
import { pnsSnapshot } from './snapshot';
import { validateCandidate } from './validate';
import { isTuning, pnsModes, resolvePnsMode, resolveTuning, tuningSchema } from './modes';
import { fillNativeZones, needsNativeFill } from '../zones/provider';
import { pcbRegionsRebuildAutomatically } from '@core/pcbZones';
import { pnsDragSchema, resolvePnsDrag, type PnsDragInput } from './drag';
import { hasNativeRules } from '@core/pcbScopedRules';

const at = z.tuple([z.number().finite(), z.number().finite()]);
const width = z.number().min(.1).max(10);
const layer = z.enum(PCB_COPPER_LAYERS);
export const pnsBeginSchema = z.object({ projectId: z.string().optional(), boardId: z.string().optional(), netId: z.string(), at, anchorId: z.string().max(1024).optional(), layer, width: width.optional(), behavior: z.enum(['shove', 'walkaround', 'highlight']).default('shove'), angle: z.enum(['45', 'orthogonal', 'free']).default('45'), alternate: z.boolean().default(false), mode: z.enum(pnsModes).default('single'), pairId: z.string().max(64).optional(), tuning: tuningSchema.partial().optional() }).strict();
export type PnsBeginInput = z.input<typeof pnsBeginSchema>;
export type PnsStepOperation = Exclude<PnsOperation, 'hello' | 'init' | 'start' | 'start-drag' | 'checkpoint' | 'restore' | 'measure'>;
export interface PnsEngine { call<T>(method: PnsOperation, params?: unknown): Promise<T>; close(): void }
export interface PnsSessionView { sessionId: string; gesture?: NativeCopperGesture; source: DesignSnapshot['source']; candidate: ValidatedPnsCandidate }
export interface PnsFinishResult extends PnsSessionView { ok: boolean; stale: boolean; problems: DrcFinding[]; result?: Record<string, unknown> }
interface Options { toolsDir?: string; createProcess?: () => PnsEngine | Promise<PnsEngine>; nativeDrc?: NativeRouteDrc; jobs?: Jobs }
interface Session {
  id: string; snapshot: DesignSnapshot; input: PnsSnapshot; key: string; netId: string; engine: PnsEngine; candidate: ValidatedPnsCandidate;
  layer: PnsSnapshot['layers'][number];
  active: PnsActiveRoute; tuningAnchor?: string;
  gesture?: NativeCopperGesture;
  terminalFixed: boolean;
  startPad?: string; endPad?: string;
  atNm: PnsPoint; anchorId?: string; lastUsed: number; stale: boolean; finishing: boolean; queued: number; tail: Promise<unknown>;
  baseline?: Promise<GeometryFinding[]>; controller: AbortController;
}
const IDLE_MS = 5 * 60 * 1000;

/** Native sessions operate on private forks. Only a checked finish dispatches canonical copper. */
export class PnsRoutingService {
  private sessions = new Map<string, Session>();
  private starting = 0;
  private closed = false;
  private timer: ReturnType<typeof setInterval>;
  private changed = () => { for (const session of this.sessions.values()) { session.stale = true; session.controller.abort(); session.engine.close(); } };

  private jobs: Jobs;

  constructor(private store: ProjectStore, private eda: EdaApi, private options: Options = {}) {
    this.jobs = options.jobs ?? new Jobs();
    store.on('project', this.changed); store.on('catalog', this.changed);
    this.timer = setInterval(() => this.prune(), 30000); this.timer.unref?.();
  }

  async status(): Promise<NativeRouterStatus> {
    const status = await locatePns(this.options.toolsDir);
    if (!status.available || !status.path) return status;
    const engine = new PnsProcess(status.path);
    try { const verified = this.verify(await engine.call('hello')); return { ...status, modes: verified.modes, keepouts: verified.keepouts, netClasses: verified.netClasses, editing: verified.editing }; }
    catch (error) { return { ...status, available: false, error: error instanceof Error ? error.message : String(error) }; }
    finally { engine.close(); }
  }

  async begin(input: PnsBeginInput): Promise<PnsSessionView> {
    if (this.closed) throw new Error('The native routing service has closed.');
    const args = pnsBeginSchema.parse(input); this.prune();
    if (args.mode === 'differential' && args.angle !== '45') throw new Error('The native differential-pair placer supports 45-degree routing only.');
    for (const session of this.sessions.values()) if (session.stale) this.drop(session);
    if (this.sessions.size + this.starting >= 4) throw new Error('Four native routing sessions are already open. Finish or cancel one.');
    if (args.projectId !== undefined && args.projectId !== this.store.project.id) throw new Error('The project changed before native routing started.');
    const boardId = boardById(this.store.project, args.boardId).id, snapshot = designSnapshot(this.store, boardId);
    const board = pnsSnapshot(snapshot.systemProject, snapshot.lookup, boardId);
    const active = resolvePnsMode({ ...snapshot.systemProject, pcb: snapshot.project.pcb }, board, args);
    if (!board.layers.includes(args.layer)) throw new Error('Native routing requires an enabled copper layer.');
    this.starting++;
    let session: Session | undefined;
    let engine: PnsEngine | undefined;
    try {
      engine = this.options.createProcess ? await this.options.createProcess() : await this.createProcess();
      session = { id: randomUUID(), snapshot, input: board, key: this.sourceKey(board, snapshot.project.pcb.routing), netId: args.netId, engine, layer: args.layer, active, tuningAnchor: args.anchorId, terminalFixed: false,
        candidate: validateCandidate({ status: 'idle', traces: board.traces, vias: board.vias }, board, args.netId),
        atNm: pointToNm(args.at), lastUsed: Date.now(), stale: false, finishing: false, queued: 0, tail: Promise.resolve(), controller: new AbortController() };
      this.sessions.set(session.id, session); this.guard(session);
      this.checkPoint(session, session.atNm); session.anchorId = this.anchor(session, args.anchorId);
      session.startPad = board.pads.find((pad) => pad.id === session!.anchorId)?.key;
      const capabilities = this.verify(await engine.call('hello'));
      if (!capabilities.modes.includes(active.mode)) throw new Error(`The verified native helper does not support ${active.mode}. Update the native runtime.`);
      if (board.keepouts?.some((keepout) => keepout.tracks || keepout.vias) && !capabilities.keepouts) throw new Error('The native helper does not support PCB keepouts. Update the verified native runtime.');
      if (snapshot.project.pcb.netClasses?.assignments.length && !capabilities.netClasses) throw new Error('The native helper does not support PCB net classes. Update the verified native runtime.');
      await this.call(session, 'init', { snapshot: board }, false);
      await this.call(session, 'start', { netId: args.netId, atNm: session.atNm, anchorId: session.anchorId, layer: args.layer, widthNm: active.widthNm, behavior: args.behavior, angle: args.angle, alternate: args.alternate, mode: active.mode, pair: active.pair, tuning: active.tuning });
      this.warm(session);
      return this.view(session);
    } catch (error) { if (session) this.drop(session); else engine?.close(); throw error; }
    finally { this.starting--; }
  }

  async beginDrag(input: PnsDragInput): Promise<PnsSessionView> {
    if (this.closed) throw new Error('The native routing service has closed.');
    const args = pnsDragSchema.parse(input); this.prune();
    for (const session of this.sessions.values()) if (session.stale) this.drop(session);
    if (this.sessions.size + this.starting >= 4) throw new Error('Four native routing sessions are already open. Finish or cancel one.');
    if (args.projectId !== undefined && args.projectId !== this.store.project.id) throw new Error('The project changed before native editing started.');
    const boardId = boardById(this.store.project, args.boardId).id, snapshot = designSnapshot(this.store, boardId);
    const board = pnsSnapshot(snapshot.systemProject, snapshot.lookup, boardId), resolved = resolvePnsDrag(board, args);
    this.starting++;
    let session: Session | undefined, engine: PnsEngine | undefined;
    try {
      engine = this.options.createProcess ? await this.options.createProcess() : await this.createProcess();
      session = { id: randomUUID(), snapshot, input: board, key: this.sourceKey(board, snapshot.project.pcb.routing), netId: resolved.netId, engine, layer: args.layer, active: resolved.active, gesture: args.kind, terminalFixed: false,
        candidate: validateCandidate({ status: 'idle', traces: board.traces, vias: board.vias }, board, resolved.netId),
        atNm: pointToNm(args.at), lastUsed: Date.now(), stale: false, finishing: false, queued: 0, tail: Promise.resolve(), controller: new AbortController() };
      this.sessions.set(session.id, session); this.guard(session); this.checkPoint(session, session.atNm);
      const capabilities = this.verify(await engine.call('hello'));
      if (!capabilities.editing.includes(args.kind)) throw new Error(`The verified native helper does not support ${args.kind}. Update the native runtime.`);
      if (board.keepouts?.some((area) => area.tracks || area.vias) && !capabilities.keepouts) throw new Error('The native helper does not support PCB keepouts. Update the verified native runtime.');
      if (snapshot.project.pcb.netClasses?.assignments.length && !capabilities.netClasses) throw new Error('The native helper does not support PCB net classes. Update the verified native runtime.');
      await this.call(session, 'init', { snapshot: board }, false);
      await this.call(session, 'start-drag', { netId: resolved.netId, atNm: session.atNm, anchorId: args.anchorId, layer: args.layer, kind: args.kind, behavior: resolved.behavior });
      this.warm(session);
      return this.view(session);
    } catch (error) { if (session) this.drop(session); else engine?.close(); throw error; }
    finally { this.starting--; }
  }

  operation(sessionId: string, operation: PnsStepOperation, params: unknown = {}): Promise<PnsSessionView> {
    const session = this.get(sessionId);
    if (operation === 'cancel') return Promise.resolve(this.cancel(sessionId));
    if (session.finishing) return Promise.reject(new Error('The native path is being checked for commit.'));
    return this.enqueue(session, async () => {
      this.guard(session);
      if (session.terminalFixed) await this.restoreActive(session);
      if (session.gesture && operation !== 'move' && operation !== 'fix') throw new Error('A copper edit has one cursor preview; use Move, Finish or Cancel.');
      let native: unknown;
      let nextLayer: Session['layer'] | undefined;
      if (operation === 'move' || operation === 'fix') {
        const args = z.object({ at, anchorId: z.string().max(1024).optional(), finish: z.boolean().optional() }).strict().parse(params);
        if (session.gesture && (args.anchorId !== undefined || operation === 'fix' && !args.finish)) throw new Error('A copper edit uses a cursor position and one checked Finish.');
        if (operation === 'fix' && isTuning(session.active.mode) && !args.finish) throw new Error('Native tuning finishes as one checked operation; use Finish to commit the preview.');
        session.atNm = pointToNm(args.at); this.checkPoint(session, session.atNm); session.anchorId = this.anchor(session, args.anchorId);
        native = { atNm: session.atNm, anchorId: session.anchorId, finish: args.finish ?? false };
      } else if (operation === 'via') {
        if (isTuning(session.active.mode)) throw new Error('Native length and skew tuning cannot add vias.');
        const args = z.object({ layer }).strict().parse(params);
        if (!session.input.layers.includes(args.layer)) throw new Error('The requested via layer is not enabled.');
        nextLayer = args.layer;
        native = args;
      } else if (operation === 'configure') {
        if (isTuning(session.active.mode)) {
          const args = z.object({ tuning: tuningSchema.partial() }).strict().parse(params), current = session.active.tuning!;
          const tuning = resolveTuning(session.active.mode, { target: current.targetNm / 1e6, tolerance: current.toleranceNm / 1e6, spacing: current.spacingNm / 1e6, minAmplitude: current.minAmplitudeNm / 1e6, maxAmplitude: current.maxAmplitudeNm / 1e6, ...args.tuning });
          native = { tuning };
        } else {
          if (session.active.mode === 'differential') throw new Error('Differential width is defined by the saved pair rule.');
          const args = z.object({ width }).strict().parse(params), widthNm = toNm(args.width);
          const member = session.input.nets.find((net) => net.id === session.netId)!;
          if (widthNm < member.minWidthNm || widthNm > (member.maxWidthNm ?? 10000000)) throw new Error('Native routing width is outside the configured net minimum or maximum.');
          native = { widthNm };
        }
      } else if (operation === 'back' || operation === 'flip') native = z.object({}).strict().parse(params);
      else throw new Error('Unsupported native routing operation.');
      if (operation === 'fix' && (native as { finish?: boolean }).finish) {
        try { await this.terminalFix(session, native); }
        catch (error) {
          if (!this.isStale(session)) await this.restoreActive(session);
          throw error;
        }
      } else {
        const previous = session.active.tuning;
        if (operation === 'configure' && isTuning(session.active.mode)) session.active.tuning = (native as { tuning: PnsActiveRoute['tuning'] }).tuning;
        try { await this.call(session, operation, native); }
        catch (error) { session.active.tuning = previous; throw error; }
      }
      if (nextLayer && session.candidate.activeLayer === undefined) session.layer = nextLayer;
      if (operation === 'via' || operation === 'back') session.anchorId = undefined;
      if (operation === 'back') this.cursorFromHead(session);
      return this.view(session);
    });
  }

  async finish(sessionId: string, origin = 'ui'): Promise<PnsFinishResult> {
    const session = this.get(sessionId);
    if (session.finishing) throw new Error('The native path is already being checked.');
    session.finishing = true;
    try {
      const label = session.gesture ? 'Checking the copper edit' : 'Checking the route';
      return await this.enqueue(session, () => this.jobs.run({ key: `pcb.edit:${session.id}`, label, place: 'pcb', signal: session.controller.signal }, async (job) => {
        this.guard(session);
        job.progress(.05, 'Finishing the path in KiCad');
        if (session.candidate.status === 'routing') await this.terminalFix(session, { atNm: session.atNm, anchorId: this.anchor(session, session.anchorId), finish: true });
        if (session.candidate.status !== 'idle') return this.rejectFinish(session, [{ kind: 'pns_blocked', message: 'The native router cannot finish this path at the current position.' }]);
        const paired = session.active.mode === 'differential';
        const intent = !paired && session.startPad && session.endPad ? { fromPad: session.startPad, toPad: session.endPad } : undefined;
        let prepared = preparePnsCommit(session.snapshot, session.candidate, session.input, session.netId, intent, session.active);
        // The regions are filled around the path only when the board rebuilds them after every change (brief 158).
        const rebuild = needsNativeFill(prepared.board.pcb) && pcbRegionsRebuildAutomatically(prepared.board.pcb);
        if (rebuild) job.progress(.15, 'KiCad fills the copper pours');
        const filled = rebuild ? await fillNativeZones(prepared.board, session.snapshot.lookup, this.eda, { toolsDir: this.options.toolsDir, signal: session.controller.signal }) : undefined;
        this.guard(session);
        if (filled) prepared = preparePnsCommit(session.snapshot, session.candidate, session.input, session.netId, intent, session.active, filled.fill);
        session.candidate = prepared.candidate;
        const problems = [...prepared.problems];
        if (paired && session.startPad && session.endPad && session.candidate.connections?.length !== 2) problems.push({ kind: 'pns_endpoint', message: 'The native differential route did not identify both actual pad-pair connections.' });
        if (!problems.length && isTuning(session.active.mode)) problems.push(...await this.measureRounded(session));
        if (!problems.length) {
          job.progress(.5, 'Checking clearances');
          if (!session.baseline) {
            const baseline = this.eda.checkGeometry(this.localCircuit(session, segmentedPnsBoard(session.snapshot.project)), session.snapshot.project.pcb);
            session.baseline = baseline;
            baseline.catch(() => { if (session.baseline === baseline) session.baseline = undefined; });
          }
          const [before, after] = await Promise.all([session.baseline, this.eda.checkGeometry(this.localCircuit(session, prepared.board), prepared.board.pcb)]);
          problems.push(...addedRouteFindings(before, after));
        }
        this.guard(session);
        if (!problems.length) job.progress(.7, 'KiCad design-rule check');
        if (!problems.length) problems.push(...await (this.options.nativeDrc ?? nativeRouteDrc)(session.snapshot.project, prepared.board, session.snapshot.lookup, this.eda, { toolsDir: this.options.toolsDir, signal: session.controller.signal, filledAfter: filled, refill: rebuild }));
        this.guard(session);
        if (problems.length) return this.rejectFinish(session, problems);
        job.progress(.95, 'Storing');
        const result = this.store.dispatch(prepared.command, origin), response = { ...this.view(session), ok: true, stale: false, problems: [], result };
        this.drop(session); return response;
      }));
    } catch (error) {
      if (this.isStale(session)) { session.stale = true; session.engine.close(); return this.failed(session, [{ kind: 'pns_session', message: error instanceof Error ? error.message : String(error) }], true); }
      return await this.rejectFinish(session, [{ kind: 'pns_check', message: error instanceof Error ? error.message : String(error) }]);
    } finally { session.finishing = false; }
  }

  cancel(sessionId: string): PnsSessionView { const session = this.get(sessionId), view = this.view(session); this.drop(session); return view; }
  close(): void { this.closed = true; clearInterval(this.timer); this.store.off('project', this.changed); this.store.off('catalog', this.changed); for (const session of this.sessions.values()) this.drop(session); }

  private async createProcess(): Promise<PnsEngine> {
    const status = await locatePns(this.options.toolsDir);
    if (!status.available || !status.path) throw new Error(status.error ?? 'The verified native KiCad PNS helper is unavailable.');
    return new PnsProcess(status.path);
  }
  private verify(value: unknown) {
    const reply = value as { engine?: string; version?: string; sourceCommit?: string; state?: unknown; capabilities?: unknown; keepouts?: unknown; netClasses?: unknown; editing?: unknown };
    if (!reply || reply.engine !== 'kicad-pns' || reply.version !== PNS_VERSION || reply.sourceCommit !== PNS_SOURCE_COMMIT) throw new Error('The native router returned an unverified engine identity.');
    const modes = reply.capabilities === undefined ? ['single'] as const : z.array(z.enum(pnsModes)).min(1).max(5).parse(reply.capabilities);
    const editing = reply.editing === undefined ? [] : z.array(z.enum(['slide', 'drag'])).max(2).parse(reply.editing);
    return { state: reply.state, modes: [...modes], keepouts: reply.keepouts === true, netClasses: reply.netClasses === true, editing };
  }
  private async call(session: Session, operation: PnsOperation, params: unknown, active = true): Promise<void> {
    this.guard(session);
    const value = await session.engine.call(operation, params);
    try {
      const reply = this.verify(value);
      this.guard(session); session.candidate = validateCandidate(reply.state, session.input, session.netId, active ? session.active : undefined); session.lastUsed = Date.now();
      if (active && session.active.mode !== 'single' && !session.candidate.measurements) throw new Error('The native helper did not return measurements for its active mode.');
      const layer = session.candidate.activeLayer ?? session.candidate.heads?.at(-1)?.layer;
      if (layer) session.layer = layer;
    } catch (error) { this.drop(session); throw error; }
  }
  private async terminalFix(session: Session, params: unknown): Promise<void> {
    await this.call(session, 'checkpoint', {});
    session.endPad = session.input.pads.find((pad) => pad.id === (params as { anchorId?: string }).anchorId)?.key;
    session.terminalFixed = true;
    await this.call(session, 'fix', params);
  }
  private async restoreActive(session: Session): Promise<void> {
    if (!session.terminalFixed) return;
    try {
      const padAnchor = session.input.pads.find((pad) => pad.id === session.anchorId);
      await this.call(session, 'restore', {}); session.terminalFixed = false;
      if (!padAnchor) { session.anchorId = undefined; if (!session.gesture) this.cursorFromHead(session); }
    }
    catch (error) { this.drop(session); throw new Error(`The native draft could not be restored. Start the path again. ${error instanceof Error ? error.message : String(error)}`); }
  }
  private async rejectFinish(session: Session, problems: DrcFinding[]): Promise<PnsFinishResult> {
    try { await this.restoreActive(session); return this.failed(session, problems); }
    catch (error) { return this.failed(session, [...problems, { kind: 'pns_restore', message: error instanceof Error ? error.message : String(error) }], true); }
  }
  /** KiCad checks the board as it stands while the person still drags; the finish compares against it (nativeDrc.ts). */
  private warm(session: Session): void {
    if (this.options.nativeDrc) return;
    const { project, lookup } = session.snapshot;
    if (needsNativeFill(project.pcb) || hasNativeRules(project.pcb)) warmNativeBaseline(project, lookup, this.eda, { toolsDir: this.options.toolsDir, refill: pcbRegionsRebuildAutomatically(project.pcb) });
  }
  private cursorFromHead(session: Session): void { const end = session.candidate.heads?.at(-1)?.points.at(-1); if (end) session.atNm = pointToNm(end); }
  private get(id: string): Session { this.prune(); const session = this.sessions.get(id); if (!session) throw new Error('The native routing session has ended. Start a new route.'); return session; }
  private isStale(session: Session): boolean {
    const source = session.snapshot.source;
    return this.closed || session.controller.signal.aborted || !this.sessions.has(session.id) || session.stale || source.projectId !== this.store.project.id || source.revision !== this.store.rev || source.catalogHash !== catalogIdentity(this.store)
      || session.key !== this.sourceKey(pnsSnapshot(this.store.project, this.store.lookup, source.boardId), projectForBoard(this.store.project, source.boardId!).pcb.routing);
  }
  private guard(session: Session): void { if (this.isStale(session)) { session.stale = true; session.controller.abort(); session.engine.close(); throw new Error('The design changed during native routing. Start the path again.'); } }
  private view(session: Session): PnsSessionView { return structuredClone({ sessionId: session.id, ...(session.gesture ? { gesture: session.gesture } : {}), source: session.snapshot.source, candidate: session.candidate }); }
  private failed(session: Session, problems: DrcFinding[], stale = false): PnsFinishResult { return { ...this.view(session), ok: false, stale, problems }; }
  private drop(session: Session): void { session.controller.abort(); session.engine.close(); this.sessions.delete(session.id); }
  private prune(): void { for (const session of this.sessions.values()) if (Date.now() - session.lastUsed > IDLE_MS && !session.finishing) this.drop(session); }
  private enqueue<T>(session: Session, work: () => Promise<T>): Promise<T> {
    if (session.queued >= 4) return Promise.reject(new Error('The native router is busy. Wait for its current cursor update.'));
    session.queued++; session.lastUsed = Date.now();
    const result = session.tail.then(work); session.tail = result.catch(() => undefined);
    return result.finally(() => { session.queued--; });
  }
  private checkPoint(session: Session, point: PnsPoint): void { if (point[0] < 0 || point[1] < 0 || point[0] > session.input.sizeNm[0] || point[1] > session.input.sizeNm[1]) throw new Error('The native routing cursor is outside the board.'); }
  private anchor(session: Session, id?: string): string | undefined {
    if (id === undefined) return undefined;
    const pad = session.input.pads.find((pad) => pad.id === id || pad.key === id);
    const item = pad ?? session.candidate.traces.find((trace) => trace.id === id) ?? session.candidate.vias.find((via) => via.id === id)
      ?? session.input.traces.find((trace) => trace.id === id) ?? session.input.vias.find((via) => via.id === id);
    if (!item || !item.netId || !session.active.netIds.includes(item.netId)) throw new Error('The native anchor is not on an active routing net.');
    if ('layer' in item && item.layer !== session.layer) throw new Error('The native anchor is on another copper layer.');
    return item.id;
  }
  private sourceKey(board: PnsSnapshot, routing: unknown): string { return JSON.stringify({ board, routing }); }
  private localCircuit(session: Session, project: DesignSnapshot['project']) {
    const pair = session.active.pair;
    const circuit = boardCircuit(project, session.snapshot.lookup);
    if (!pair) return circuit;
    // The authoritative native gate below applies scoped pair rules to every copper item.
    const clearance = Math.min(pcbConfiguration(project.pcb).rules.clearance, ...session.input.nets.map((net) => (net.clearanceNm ?? session.input.rules.clearanceNm) / 1e6), pair.gapNm / 1e6, pair.viaGapNm / 1e6);
    return circuit.map((item) => item.type === 'pcb_board' ? { ...item, min_trace_to_pad_edge_clearance: clearance, min_pad_edge_to_pad_edge_clearance: clearance } : item);
  }
  private async measureRounded(session: Session): Promise<DrcFinding[]> {
    const snapshot: PnsSnapshot = { ...session.input,
      traces: session.candidate.traces.map((trace) => ({ id: trace.id, sourceId: trace.sourceId ?? trace.id, netId: trace.netId, layer: trace.layer, widthNm: toNm(trace.width), pointsNm: trace.points.map(pointToNm) as [PnsPoint, PnsPoint] })),
      vias: session.candidate.vias.map((via) => ({ id: via.id, sourceId: via.sourceId ?? via.id, netId: via.netId, atNm: pointToNm(via.at), drillNm: toNm(via.drill), diameterNm: toNm(via.diameter) })) };
    const selected = snapshot.traces.find((trace) => trace.sourceId === session.tuningAnchor && trace.netId === session.netId);
    if (!selected) return [{ kind: 'pns_tuning', message: 'Native tuning lost the selected source path.' }];
    const engine = this.options.createProcess ? await this.options.createProcess() : await this.createProcess();
    try {
      this.verify(await engine.call('hello')); this.guard(session);
      const reply = this.verify(await engine.call('measure', { snapshot, mode: session.active.mode, netId: session.netId, anchorId: selected.id, atNm: selected.pointsNm[0], pair: session.active.pair, tuning: session.active.tuning }));
      const measured = validateCandidate(reply.state, snapshot, session.netId, session.active).measurements;
      if (!measured) throw new Error('The native rounded path measurement is missing.');
      session.candidate.measurements = measured;
      const actual = session.active.mode === 'tune-skew' ? measured.skew : measured.length;
      if (measured.tuningStatus !== 'tuned' || actual === undefined || measured.target === undefined || measured.tolerance === undefined || Math.abs(actual - measured.target) > measured.tolerance + 1e-9) return [{ kind: 'pns_tuning_target', message: 'The rounded native path is outside its configured tuning target and tolerance.' }];
      return [];
    } finally { engine.close(); }
  }
}
