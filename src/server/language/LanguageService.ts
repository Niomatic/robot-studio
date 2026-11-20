import { join } from 'node:path';
import { generatedNames } from '@core/codegen/names';
import { buildSketch } from '@core/sketch';
import type { ProjectStore } from '../store';
import { ClangdClient, type ClangdDiagnostics } from './ClangdClient';
import { locateClangd } from './ClangdLocator';
import { LanguageWorkspace, type PreparedWorkspace } from './LanguageWorkspace';
import { answer, CODE_QUERY_KINDS, type CodeQuery, type CodeQueryKind, type OpenFile } from './requests';
import { renameFiles, uriKey } from './results';

export { CODE_QUERY_KINDS, type CodeQuery, type CodeQueryKind } from './requests';

/** Where a source file is asked about: one-based positions, optional unsaved text of `path`. */
type At = Pick<CodeQuery, 'partId' | 'path' | 'line' | 'column' | 'endLine' | 'endColumn' | 'text'>;
export interface CodeRename extends Omit<At, 'endLine' | 'endColumn'> { newName: string }
/** Questions whose answer lies in other files too: every file of the controller is opened in clangd first. */
const CROSS_FILE = new Set<CodeQueryKind>(['references', 'implementation']);

interface Session {
  client: ClangdClient;
  prepared: PreparedWorkspace;
  opened: Map<string, { text: string; version: number }>;
  diagnostics: Map<string, ClangdDiagnostics>;
  onExit: () => void;
  tail: Promise<void>;
  queued: number;
}

/** Controller source workspaces and language servers are derived state, never project data. */
export class LanguageService {
  private workspace: LanguageWorkspace;
  private sessions = new Map<string, Promise<Session>>();
  private closed = false;

  constructor(private store: ProjectStore, private dataDir: string) {
    this.workspace = new LanguageWorkspace(dataDir);
  }

  async status() {
    return { ...await locateClangd(join(this.dataDir, 'tools')), sessions: this.sessions.size, language: 'cpp', source: 'clangd over VS Code JSON-RPC' };
  }

  private key(partId: string): string {
    const part = this.store.project.parts.find((p) => p.id === partId);
    if (!part) throw new Error(`Controller "${partId}" does not exist.`);
    const def = this.store.lookup(part.moduleId);
    if (!def?.programmable) throw new Error(`${partId} is not a programmable controller.`);
    const sketch = buildSketch(this.store.project, this.store.lookup, partId);
    return JSON.stringify([this.store.project.id, partId, sketch.fqbn, sketch.name]);
  }

  private session(partId: string): Promise<Session> {
    if (this.closed) return Promise.reject(new Error('The language service has closed.'));
    const key = this.key(partId);
    const known = this.sessions.get(key);
    if (known) return known;
    // Discard old projects/targets, and bound native-process memory while agents visit controllers.
    for (const [other, promise] of this.sessions) {
      const [projectId, controller] = JSON.parse(other) as string[];
      if (projectId !== this.store.project.id || controller === partId || this.sessions.size >= 4) {
        this.sessions.delete(other);
        void promise.then((s) => s.client.dispose()).catch(() => undefined);
      }
    }
    let opening: Promise<Session>;
    opening = this.open(partId, () => {
      if (this.sessions.get(key) === opening) this.sessions.delete(key);
    }).catch((error) => {
      if (this.sessions.get(key) === opening) this.sessions.delete(key);
      throw error;
    });
    this.sessions.set(key, opening);
    return opening;
  }

  private async open(partId: string, onExit: () => void): Promise<Session> {
    const prepared = await this.workspace.prepare(this.store.project, this.store.lookup, partId);
    const diagnostics = new Map<string, ClangdDiagnostics>();
    const client = await this.startClient(prepared, diagnostics, onExit);
    return { client, prepared, diagnostics, onExit, opened: new Map(), tail: Promise.resolve(), queued: 0 };
  }

  private async startClient(prepared: PreparedWorkspace, diagnostics: Map<string, ClangdDiagnostics>, onExit: () => void): Promise<ClangdClient> {
    const found = await locateClangd(join(this.dataDir, 'tools'));
    if (!found.available || !found.path) throw new Error(found.error ?? 'clangd is not installed.');
    const client = new ClangdClient(found.path, prepared.root, { onExit, onDiagnostics: (params) => {
      const key = uriKey(params.uri);
      if (key) diagnostics.set(key, params);
    } });
    try {
      await client.start();
      if (this.closed) throw new Error('The language service closed while starting clangd.');
      return client;
    } catch (error) { client.dispose(); throw error; }
  }

  async query(input: CodeQuery) {
    if (!CODE_QUERY_KINDS.includes(input.kind)) throw new Error('Unsupported language query.');
    return this.withFile(input, (file) => answer(input.kind, file), CROSS_FILE.has(input.kind));
  }

  /** The files a rename rewrites, whole; the caller writes them in one step (firmware.writeMany). */
  async rename(input: CodeRename) {
    if (typeof input.newName !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(input.newName)) throw new Error(`"${input.newName}" is not a valid C++ name: use letters, digits and _, not starting with a digit.`);
    this.key(input.partId);
    const part = this.store.project.parts.find((p) => p.id === input.partId)!;
    const generated = generatedNames(this.store.lookup(part.moduleId)!);
    const reply = await this.withFile(input, async (file) => {
      const edit = await file.client.request('textDocument/rename', { textDocument: { uri: file.file.uri }, position: file.position, newName: input.newName });
      return renameFiles(edit, file.files.map((f) => (f.path === input.path ? { ...f, text: file.text } : f)), generated);
    }, true);
    return { ...reply.result, source: reply.source, stale: reply.stale };
  }

  /** Brings the controller's workspace and this file up to date in clangd (one request at a time per controller), then asks. */
  private async withFile<T>(input: At, work: (file: OpenFile) => Promise<T>, everyFile = false) {
    const ranged = input.endLine !== undefined || input.endColumn !== undefined;
    const coordinates = [input.line, input.column, ...(ranged ? [input.endLine, input.endColumn] : [])];
    if (!coordinates.every((n) => Number.isInteger(n) && (n as number) >= 1)) throw new Error('Line and column must be positive whole numbers.');
    if (input.text !== undefined && (typeof input.text !== 'string' || Buffer.byteLength(input.text, 'utf8') > 1_048_576)) throw new Error('Source overlay must be text up to 1 MB.');
    const key = this.key(input.partId);
    const session = await this.session(input.partId);
    if (session.queued >= 8) throw new Error('The language server is busy; wait for the current requests to finish.');
    session.queued++;
    const previous = session.tail;
    let release!: () => void;
    session.tail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      if (key !== this.key(input.partId)) throw new Error('The controller target changed; request code intelligence again.');
      const source = { projectId: this.store.project.id, revision: this.store.rev };
      const previousContext = session.prepared.contextIdentity;
      const previousFiles = new Map(session.prepared.files.filter((f) => f.path !== input.path).map((f) => [f.path, f.text]));
      session.prepared = await this.workspace.prepare(this.store.project, this.store.lookup, input.partId);
      const contextChanged = previousContext !== session.prepared.contextIdentity;
      const dependenciesChanged = session.prepared.files.filter((f) => f.path !== input.path).some((f) => previousFiles.get(f.path) !== f.text)
        || [...previousFiles.keys()].some((path) => !session.prepared.files.some((f) => f.path === path));
      if (contextChanged) {
        // clangd caches compile_commands independently of TU lifetime; new flags need a new process.
        session.client.dispose();
        session.opened.clear();
        session.diagnostics.clear();
        try { session.client = await this.startClient(session.prepared, session.diagnostics, session.onExit); }
        catch (error) { session.onExit(); throw error; }
      } else if (dependenciesChanged) {
        // clangd may answer from the old preamble while even a forced rebuild is pending.
        // Reopening gives every dependent TU a fresh first-preamble barrier, without timed sleeps.
        for (const uri of session.opened.keys()) await session.client.close(uri);
        session.opened.clear();
        session.diagnostics.clear();
      }
      for (const [uri, opened] of session.opened) {
        const updated = session.prepared.files.find((f) => f.uri === uri);
        if (!updated) { await session.client.close(uri); session.opened.delete(uri); }
        else if (updated.path !== input.path && opened.text !== updated.text) {
          await session.client.change(uri, updated.text, opened.version + 1);
          session.opened.set(uri, { text: updated.text, version: opened.version + 1 });
        }
      }
      const file = session.prepared.files.find((f) => f.path === input.path);
      if (!file) throw new Error(`File "${input.path}" is not in ${input.partId}'s source workspace.`);
      const text = input.text ?? file.text;
      const lines = text.split('\n');
      const inside = (line: number, column: number) => line <= lines.length && column <= lines[line - 1].replace(/\r$/, '').length + 1;
      if (!inside(input.line, input.column) || (ranged && !inside(input.endLine!, input.endColumn!))) throw new Error('The requested position is outside the source file.');
      const opened = session.opened.get(file.uri);
      const version = opened ? opened.version + (opened.text === text && !dependenciesChanged ? 0 : 1) : 1;
      if (!opened) await session.client.open(file.uri, text, version);
      else if (opened.text !== text) await session.client.change(file.uri, text, version);
      session.opened.set(file.uri, { text, version });
      // Usages and renames reach across files, and clangd (without a background index) knows a file once it has parsed it.
      if (everyFile) for (const other of session.prepared.files) {
        if (other.uri === file.uri) continue;
        if (!session.opened.has(other.uri)) {
          await session.client.open(other.uri, other.text, 1);
          session.opened.set(other.uri, { text: other.text, version: 1 });
        }
        await session.client.request('textDocument/documentSymbol', { textDocument: { uri: other.uri } });
      }
      // Completion can otherwise return only heuristic keywords while the first preamble is still loading.
      const symbols = await session.client.request('textDocument/documentSymbol', { textDocument: { uri: file.uri } });
      const result = await work({
        client: session.client, file, files: session.prepared.files, text, lines, version, symbols,
        position: { line: input.line - 1, character: input.column - 1 },
        ...(ranged ? { end: { line: input.endLine! - 1, character: input.endColumn! - 1 } } : {}),
        published: session.diagnostics.get(uriKey(file.uri)!),
      });
      return { source, partId: input.partId, path: input.path, mode: session.prepared.mode, warning: session.prepared.warning, stale: this.store.project.id !== source.projectId || this.store.rev !== source.revision, result };
    } finally { session.queued--; release(); }
  }

  close(): void {
    this.closed = true;
    for (const session of this.sessions.values()) void session.then((s) => s.client.dispose()).catch(() => undefined);
    this.sessions.clear();
  }
}
