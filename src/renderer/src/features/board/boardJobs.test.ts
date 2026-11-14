import { describe, expect, it, vi } from 'vitest';
import { BoardJobs, boardDownloads, boardDownloadUrl, boardJobResult, boardJobStale, type BoardJobContext, type BoardJobScope } from './boardJobs';

const scope: BoardJobScope = { projectId: 'robot-A', boardId: 'PCB1' };
const context: BoardJobContext = { valid: true, revision: 7, identity: 'catalog-A' };
const job = (status = 'running', extra = {}) => ({ id: 'job-1', kind: 'drc', status, folder: 'D:\\exports\\job1', source: { ...scope, revision: 7 }, stale: false, ...extra });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }

describe('PCB job sessions', () => {
  it('starts once under duplicate clicks, retains the ID after observers close, and resumes the same job', async () => {
    const response = deferred<unknown>(), call = vi.fn((method: string) => method === 'kicad.check' ? response.promise : Promise.resolve(job('completed', { result: { ok: true, findings: [] } })));
    const sessions = new BoardJobs(call, () => context), listener = vi.fn(), detach = sessions.subscribe(listener);
    const starting = sessions.start(scope, 'drc');
    await sessions.start(scope, 'drc');
    expect(call).toHaveBeenCalledTimes(1);
    detach(); response.resolve(job()); await starting;
    expect(sessions.read(scope).job?.id).toBe('job-1');
    await sessions.poll(scope);
    expect(sessions.read(scope).job?.status).toBe('completed');
    expect(boardJobResult(sessions.read(scope))).toMatchObject({ ok: true });
    expect(call.mock.calls.map(([method]) => method)).toEqual(['kicad.check', 'kicad.job']);
  });

  it('cancels a newly returned job from a different server project and never publishes its output', async () => {
    const call = vi.fn(async (method: string) => method === 'kicad.check' ? job('running', { source: { ...scope, projectId: 'robot-B', revision: 7 } }) : undefined);
    const sessions = new BoardJobs(call, () => context);
    await sessions.start(scope, 'drc');
    expect(call).toHaveBeenLastCalledWith('kicad.cancel', { id: 'job-1' });
    expect(sessions.read(scope).error).toMatch(/project changed/);
    expect(sessions.read(scope).job).toBeUndefined();
    expect(boardJobResult(sessions.read(scope))).toBeUndefined();
  });

  it('ignores an earlier delayed running reply after a later poll has completed', async () => {
    const older = deferred<unknown>(); let polls = 0;
    const call = vi.fn(async (method: string) => method === 'kicad.check' ? job() : ++polls === 1 ? older.promise : job('completed', { result: { ok: false, reportPath: 'D:\\exports\\drc.json' } }));
    const sessions = new BoardJobs(call, () => context);
    await sessions.start(scope, 'drc');
    const pending = sessions.poll(scope); await sessions.poll(scope);
    older.resolve(job()); await pending;
    expect(sessions.read(scope).job?.status).toBe('completed');
    expect(boardJobResult(sessions.read(scope))?.ok).toBe(false);
  });

  it('keeps active IDs when local exports or a second board try to start another operation', async () => {
    const call = vi.fn(async () => job()), sessions = new BoardJobs(call, () => context);
    await sessions.start(scope, 'drc');
    await sessions.export(scope, 'local');
    await sessions.start({ ...scope, boardId: 'PCB2' }, 'fabrication');
    expect(call).toHaveBeenCalledTimes(1);
    expect(sessions.read(scope).job?.id).toBe('job-1');
    expect(sessions.read({ ...scope, boardId: 'PCB2' }).error).toMatch(/already running/);
  });

  it('marks missing server jobs failed after restart so a new job can be started', async () => {
    const call = vi.fn(async (method: string) => { if (method === 'kicad.job') throw new Error('Unknown KiCad job job-1.'); return job(); });
    const sessions = new BoardJobs(call, () => context);
    await sessions.start(scope, 'drc'); await sessions.poll(scope);
    expect(sessions.running()).toBeUndefined(); expect(sessions.read(scope).job?.status).toBe('failed');
    await sessions.start(scope, 'drc');
    expect(call.mock.calls.filter(([method]) => method === 'kicad.check')).toHaveLength(2);
  });

  it('does not trust completed measurements after revision, library or active-target changes', async () => {
    const sessions = new BoardJobs(async () => job('completed', { result: { ok: true } }), () => context);
    await sessions.start(scope, 'drc');
    expect(boardJobStale(sessions.read(scope), context, scope)).toBe(false);
    for (const changed of [{ ...context, revision: 8 }, { ...context, identity: 'catalog-B' }, { ...context, valid: false }]) expect(boardJobStale(sessions.read(scope), changed, scope)).toBe(true);
    const moved = new BoardJobs(async () => job('completed', { source: { ...scope, revision: 8 }, result: { ok: true } }), () => context);
    await moved.start(scope, 'drc');
    expect(boardJobStale(moved.read(scope), { ...context, revision: 8 }, scope)).toBe(true);
  });

  it('rejects wrong-target local exports and hides every partial failed or cancelled native output', async () => {
    const local = new BoardJobs(async () => ({ source: { ...scope, projectId: 'robot-B', revision: 7 }, stale: false, zip: 'D:\\exports\\wrong.zip' }), () => context);
    await local.export(scope, 'local');
    expect(local.read(scope).artifact).toBeUndefined(); expect(local.read(scope).error).toMatch(/another project/);
    for (const status of ['failed', 'cancelled', 'running']) {
      const sessions = new BoardJobs(async () => job(status, { result: { zip: 'D:\\exports\\partial.zip' } }), () => context);
      await sessions.start(scope, 'drc');
      expect(boardDownloads(boardJobResult(sessions.read(scope)))).toEqual([]);
    }
  });

  it('offers native packages and explicit loopback download URLs while preserving path spaces and Unicode', () => {
    const path = 'D:\\exports\\robot A\\板 package.zip';
    expect(boardDownloads({ zip: path, gerbers: ['D:\\exports\\F_Cu.gbr'] })[0]).toEqual({ path, label: 'Download package' });
    expect(new URL(boardDownloadUrl(7841, path)!).searchParams.get('path')).toBe(path);
    expect(boardDownloadUrl(7841, 'https://example.com/file.zip')).toBeUndefined();
    expect(boardDownloadUrl(0, path)).toBeUndefined();
    expect(boardDownloads({ schematic: 'D:\\exports\\hierarchy\\robot.kicad_sch' })).toEqual([]);
  });

  it('bounds retained completed sessions and notifies other-board observers when the global running job finishes', async () => {
    const sessions = new BoardJobs(async (_method, params) => {
      const boardId = (params as { boardId?: string }).boardId ?? 'PCB1';
      return { source: { ...scope, boardId, revision: 7 }, stale: false, folder: 'D:\\exports', zip: `D:\\exports\\${boardId}.zip` };
    }, () => context);
    for (let i = 0; i < 13; i++) await sessions.export({ ...scope, boardId: `PCB${i}` }, 'local');
    expect(sessions.read({ ...scope, boardId: 'PCB0' }).artifact).toBeUndefined();
    expect(sessions.read({ ...scope, boardId: 'PCB12' }).artifact).toBeDefined();
    const native = new BoardJobs(async (method) => method === 'kicad.check' ? job() : job('completed', { result: { ok: true } }), () => context);
    await native.start(scope, 'drc'); const before = native.snapshot();
    await native.poll(scope);
    expect(native.snapshot()).toBeGreaterThan(before); expect(native.running()).toBeUndefined();
  });

  it('binds every native and local export request to the captured project before the server starts work', async () => {
    for (const kind of ['drc', 'fabrication', 'model'] as const) {
      const call = vi.fn(async () => job('completed', { kind })), sessions = new BoardJobs(call, () => context);
      await sessions.start(scope, kind, 'glb');
      expect(call).toHaveBeenCalledWith(kind === 'drc' ? 'kicad.check' : `kicad.${kind}`, { ...scope, ...(kind === 'drc' ? { kind: 'drc' } : kind === 'model' ? { format: 'glb' } : {}) });
    }
    for (const kind of ['local', 'kicad'] as const) {
      const call = vi.fn(async () => ({ source: { ...scope, revision: 7 }, stale: false })), sessions = new BoardJobs(call, () => context);
      await sessions.export(scope, kind);
      expect(call).toHaveBeenCalledWith(kind === 'local' ? 'board.export' : 'board.kicad', scope);
    }
  });
});
