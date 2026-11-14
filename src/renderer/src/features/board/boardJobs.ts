export interface BoardJobScope { projectId: string; boardId: string }
export interface BoardJobSource extends BoardJobScope { revision: number }
export type BoardJobKind = 'drc' | 'fabrication' | 'model';
export interface NativeBoardJob {
  id: string; kind: BoardJobKind; status: 'running' | 'completed' | 'failed' | 'cancelled';
  source: BoardJobSource; stale: boolean; folder: string; result?: unknown; error?: string;
}
export interface NativeBoardStatus { available: boolean; supported: boolean; version?: string; error?: string }
export interface BoardJobContext { valid: boolean; revision: number; identity: string }
export interface BoardArtifact { source: BoardJobSource; stale: boolean; result: Record<string, unknown>; folder?: string }
export interface BoardJobState { job?: NativeBoardJob; artifact?: BoardArtifact; basis?: BoardJobContext; pending: boolean; error?: string }
export interface BoardDownload { path: string; label: string }
const EMPTY: BoardJobState = { pending: false };
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
export const boardStrings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const scopeKey = (scope: BoardJobScope) => JSON.stringify([scope.projectId, scope.boardId]);

function source(value: unknown): BoardJobSource {
  if (!record(value) || typeof value.projectId !== 'string' || typeof value.boardId !== 'string' || typeof value.revision !== 'number' || !Number.isFinite(value.revision)) throw new Error('The export has no valid board source.');
  return { projectId: value.projectId, boardId: value.boardId, revision: value.revision };
}
export function nativeBoardJob(value: unknown): NativeBoardJob {
  if (!record(value) || typeof value.id !== 'string' || !['drc', 'fabrication', 'model'].includes(String(value.kind)) || !['running', 'completed', 'failed', 'cancelled'].includes(String(value.status)) || typeof value.folder !== 'string') throw new Error('KiCad returned an unsupported job response.');
  return { id: value.id, kind: value.kind as BoardJobKind, status: value.status as NativeBoardJob['status'], source: source(value.source), folder: value.folder, stale: value.stale !== false, result: value.result, ...(typeof value.error === 'string' ? { error: value.error } : {}) };
}
export function boardJobStale(state: BoardJobState, context: BoardJobContext, scope: BoardJobScope): boolean {
  const item = state.job ?? state.artifact;
  return !!item && (!context.valid || item.stale || item.source.projectId !== scope.projectId || item.source.boardId !== scope.boardId || item.source.revision !== context.revision || state.basis?.revision !== item.source.revision || state.basis.identity !== context.identity);
}
export function boardJobResult(state: BoardJobState): Record<string, unknown> | undefined {
  if (state.pending) return undefined;
  if (state.job) return state.job.status === 'completed' && record(state.job.result) ? state.job.result : undefined;
  return state.artifact?.result;
}
export function boardDownloads(result: Record<string, unknown> | undefined, folder?: string): BoardDownload[] {
  if (!result) return [];
  const files: BoardDownload[] = [];
  const add = (path: unknown, label: string) => { if (typeof path === 'string' && !files.some((item) => item.path === path)) files.push({ path, label }); };
  // A hierarchy's root schematic is not a self-contained download; PCB packages do not include its child sheets.
  for (const [key, label] of [['zip', 'Download package'], ['path', 'Download model / board'], ['projectPath', 'KiCad project'], ['reportPath', 'Native DRC report'], ['board', 'KiCad board'], ['bom', 'Bill of materials'], ['positions', 'Placement table'], ['stackup', 'Stackup profile']]) add(result[key], label);
  for (const key of ['gerbers', 'drills']) for (const path of boardStrings(result[key])) add(path, path.split(/[\\/]/).pop() ?? path);
  if (folder) for (const name of boardStrings(result.files)) if (!/[\\/]/.test(name)) add(folder.replace(/[\\/]$/, '') + '/' + name, name);
  return files;
}
export function boardDownloadUrl(port: number, path: string): string | undefined {
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !/^(?:[A-Za-z]:[\\/]|[\\/])/.test(path)) return undefined;
  return `http://127.0.0.1:${port}/exports/download?path=${encodeURIComponent(path)}`;
}

/** Retain job IDs across dialog closes; there is no timer or network activity without a mounted observer. */
export class BoardJobs {
  private entries = new Map<string, BoardJobState>();
  private listeners = new Set<() => void>();
  private polls = new Map<string, number>();
  private starting = false;
  private version = 0;
  constructor(private call: (method: string, params?: unknown) => Promise<unknown>, private context: (scope: BoardJobScope) => BoardJobContext) {}
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.version;
  read = (scope: BoardJobScope): BoardJobState => this.entries.get(scopeKey(scope)) ?? EMPTY;
  running(): NativeBoardJob | undefined { return [...this.entries.values()].map((state) => state.job).find((job) => job?.status === 'running'); }
  private write(scope: BoardJobScope, patch: Partial<BoardJobState>) {
    const key = scopeKey(scope);
    this.entries.set(key, { ...this.read(scope), ...patch });
    while (this.entries.size > 12) {
      const oldest = [...this.entries].find(([id, state]) => id !== key && !state.pending && state.job?.status !== 'running');
      if (!oldest) break;
      this.entries.delete(oldest[0]);
      this.polls.delete(oldest[0]);
    }
    this.version++;
    this.listeners.forEach((listener) => listener());
  }
  async start(scope: BoardJobScope, kind: BoardJobKind, format: 'step' | 'glb' = 'step') {
    if (this.starting || this.running()) return this.write(scope, { error: 'A KiCad job is already running. Follow or cancel it before starting another.' });
    const basis = this.context(scope);
    if (!basis.valid) return this.write(scope, { error: 'The project or board changed. Reopen this dialog.' });
    this.starting = true;
    this.write(scope, { pending: true, error: undefined, job: undefined, artifact: undefined, basis });
    try {
      const method = kind === 'drc' ? 'kicad.check' : `kicad.${kind}`;
      const job = nativeBoardJob(await this.call(method, { projectId: scope.projectId, boardId: scope.boardId, ...(kind === 'drc' ? { kind: 'drc' } : kind === 'model' ? { format } : {}) }));
      if (scopeKey(job.source) !== scopeKey(scope)) {
        if (job.status === 'running') await this.call('kicad.cancel', { id: job.id }).catch(() => undefined);
        throw new Error('The server project changed before the job started. Output from the mismatched job was ignored.');
      }
      this.write(scope, { job });
    } catch (error) { this.write(scope, { error: error instanceof Error ? error.message : String(error) }); }
    finally { this.starting = false; this.write(scope, { pending: false }); }
  }
  async poll(scope: BoardJobScope) {
    const id = this.read(scope).job?.id;
    if (!id) return;
    const key = scopeKey(scope), sequence = (this.polls.get(key) ?? 0) + 1;
    this.polls.set(key, sequence);
    try {
      const job = nativeBoardJob(await this.call('kicad.job', { id }));
      if (this.read(scope).job?.id !== id || this.polls.get(key) !== sequence) return;
      if (job.id !== id || scopeKey(job.source) !== scopeKey(scope)) throw new Error('KiCad returned a different job source.');
      this.write(scope, { job, error: undefined });
    } catch (error) {
      if (this.read(scope).job?.id !== id || this.polls.get(key) !== sequence) return;
      const message = error instanceof Error ? error.message : String(error);
      this.write(scope, { error: message, ...(/Unknown KiCad job/.test(message) ? { job: { ...this.read(scope).job!, status: 'failed', error: 'This job is no longer retained by the server. Run it again.' } } : {}) });
    }
  }
  async cancel(scope: BoardJobScope) {
    const id = this.read(scope).job?.id;
    if (!id) return;
    try { await this.call('kicad.cancel', { id }); await this.poll(scope); }
    catch (error) { this.write(scope, { error: error instanceof Error ? error.message : String(error) }); }
  }
  async export(scope: BoardJobScope, kind: 'local' | 'kicad') {
    const basis = this.context(scope);
    if (!basis.valid || this.read(scope).pending) return;
    if (this.starting || this.running()) return this.write(scope, { error: 'Finish or cancel the current job before generating another output.' });
    this.starting = true;
    this.write(scope, { pending: true, error: undefined, job: undefined, artifact: undefined, basis });
    try {
      const value = await this.call(kind === 'local' ? 'board.export' : 'board.kicad', { projectId: scope.projectId, boardId: scope.boardId });
      if (!record(value)) throw new Error('The board export returned an unsupported response.');
      const origin = source(value.source);
      if (scopeKey(origin) !== scopeKey(scope)) throw new Error('The export belongs to another project or board.');
      this.write(scope, { artifact: { source: origin, stale: value.stale !== false, result: value, ...(typeof value.folder === 'string' ? { folder: value.folder } : {}) } });
    } catch (error) { this.write(scope, { error: error instanceof Error ? error.message : String(error) }); }
    finally { this.starting = false; this.write(scope, { pending: false }); }
  }
}
