import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CancellationTokenSource, createMessageConnection, ErrorCodes, ResponseError, type MessageConnection } from 'vscode-jsonrpc/node.js';

export interface ClangdDiagnostics {
  uri: string;
  version?: number;
  diagnostics: {
    range: { start: { line: number; character: number }; end: { line: number; character: number } };
    message: string;
    severity?: number;
    code?: string | number;
    source?: string;
  }[];
}

export interface SemanticLegend {
  tokenTypes: string[];
  tokenModifiers: string[];
}

interface ServerCapabilities {
  positionEncoding?: string;
  semanticTokensProvider?: { legend?: SemanticLegend };
}

/** What Robot Studio can take from clangd: the editor features of the Code place, nothing that runs commands on the host. */
const TEXT_DOCUMENT_CAPABILITIES = {
  completion: { completionItem: { snippetSupport: false } },
  hover: { contentFormat: ['markdown', 'plaintext'] },
  definition: {}, typeDefinition: {}, implementation: {}, references: {},
  documentSymbol: { hierarchicalDocumentSymbolSupport: true },
  documentHighlight: {},
  signatureHelp: { signatureInformation: { parameterInformation: { labelOffsetSupport: true } } },
  formatting: {},
  rename: { prepareSupport: true },
  codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ['quickfix', 'refactor', 'source'] } } },
  inlayHint: {},
  semanticTokens: {
    requests: { full: true },
    formats: ['relative'],
    tokenTypes: ['namespace', 'type', 'class', 'enum', 'interface', 'struct', 'typeParameter', 'parameter', 'variable', 'property', 'enumMember', 'event', 'function', 'method', 'macro', 'keyword', 'modifier', 'comment', 'string', 'number', 'regexp', 'operator', 'decorator', 'concept', 'bracket', 'label', 'unknown'],
    tokenModifiers: ['declaration', 'definition', 'readonly', 'static', 'deprecated', 'abstract', 'async', 'modification', 'documentation', 'defaultLibrary', 'deduced', 'virtual', 'dependentName', 'usedAsMutableReference', 'usedAsMutablePointer', 'constructorOrDestructor', 'userDefined', 'functionScope', 'classScope', 'fileScope', 'globalScope'],
  },
  foldingRange: {},
  publishDiagnostics: { versionSupport: true },
};

export interface ClangdClientOptions {
  onDiagnostics?: (params: ClangdDiagnostics) => void;
  onExit?: (error: Error) => void;
  startupTimeoutMs?: number;
  requestTimeoutMs?: number;
}

/** One clangd process and the maintained VS Code JSON-RPC transport; project files never supply its flags. */
export class ClangdClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private connection: MessageConnection | null = null;
  private starting: Promise<void> | null = null;
  private ready = false;
  private disposed = false;
  private failure: Error | null = null;
  private stderr = '';
  private pending = new Set<(error: Error) => void>();
  private startupTimeoutMs: number;
  private requestTimeoutMs: number;
  private capabilities: ServerCapabilities = {};

  constructor(private executable: string, private root: string, private options: ClangdClientOptions = {}) {
    this.startupTimeoutMs = options.startupTimeoutMs ?? 15_000;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 10_000;
    for (const timeout of [this.startupTimeoutMs, this.requestTimeoutMs]) {
      if (!Number.isFinite(timeout) || timeout <= 0 || timeout > 60_000) throw new Error('clangd timeouts must be between 1 and 60000 ms.');
    }
  }

  start(): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    this.starting ??= this.initialize().catch((error: unknown) => {
      const failure = error instanceof Error ? error : new Error(String(error));
      this.stop(failure);
      throw failure;
    });
    return this.starting;
  }

  private async initialize(): Promise<void> {
    const child = spawn(this.executable, [
      '--background-index=false', '--clang-tidy=false', '--enable-config=false',
      `--compile-commands-dir=${this.root}`, '--log=error',
    ], { cwd: this.root, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;
    child.stderr.on('data', (bytes: Buffer) => { this.stderr = (this.stderr + bytes.toString('utf8')).slice(-8192); });
    child.once('error', (error) => this.stop(new Error(`clangd could not start: ${error.message}`)));
    child.once('exit', (code, signal) => this.stop(new Error(`clangd exited (${signal ?? code ?? 'unknown'}). ${this.stderr.trim()}`.trim())));
    // A failed spawn destroys stdin; do not queue protocol writes before the process exists.
    await this.bounded(new Promise<void>((resolve) => child.once('spawn', resolve)), 'process start', this.startupTimeoutMs);
    const connection = createMessageConnection(child.stdout, child.stdin);
    this.connection = connection;
    connection.onClose(() => this.stop(new Error(`clangd closed its connection. ${this.stderr.trim()}`.trim())));
    connection.onError(([error]) => this.stop(new Error(`clangd connection failed: ${error.message}`)));
    connection.onNotification('textDocument/publishDiagnostics', (params: ClangdDiagnostics) => this.options.onDiagnostics?.(params));
    // Server requests cannot apply edits, open files or invoke commands on the host.
    connection.onRequest((method) => { throw new ResponseError(ErrorCodes.MethodNotFound, `Robot Studio does not accept server request ${method}.`); });
    connection.listen();
    const rootUri = pathToFileURL(this.root).href;
    const initialized = await this.bounded(connection.sendRequest<{ capabilities?: ServerCapabilities }>('initialize', {
      processId: process.pid,
      clientInfo: { name: 'Robot Studio' },
      rootUri,
      workspaceFolders: [{ uri: rootUri, name: basename(this.root) }],
      capabilities: {
        general: { positionEncodings: ['utf-16'] },
        workspace: { applyEdit: false },
        textDocument: TEXT_DOCUMENT_CAPABILITIES,
      },
    }), 'initialize', this.startupTimeoutMs);
    this.capabilities = initialized.capabilities ?? {};
    if (initialized.capabilities?.positionEncoding && initialized.capabilities.positionEncoding !== 'utf-16') throw new Error('clangd did not accept UTF-16 positions.');
    await this.bounded(connection.sendNotification('initialized', {}), 'initialized', this.startupTimeoutMs);
    if (this.failure) throw this.failure;
    this.ready = true;
  }

  /** The token types and modifiers clangd numbers its semantic tokens by (from its initialize answer). */
  get semanticLegend(): SemanticLegend {
    return this.capabilities.semanticTokensProvider?.legend ?? { tokenTypes: [], tokenModifiers: [] };
  }

  open(uri: string, text: string, version = 1): Promise<void> {
    return this.notify('textDocument/didOpen', { textDocument: { uri, languageId: 'cpp', version, text } });
  }

  change(uri: string, text: string, version: number, forceRebuild = false): Promise<void> {
    return this.notify('textDocument/didChange', {
      textDocument: { uri, version }, contentChanges: [{ text }], wantDiagnostics: true,
      // clangd extension: disk dependencies can change while the main text stays identical.
      ...(forceRebuild ? { forceRebuild: true } : {}),
    });
  }

  close(uri: string): Promise<void> {
    return this.notify('textDocument/didClose', { textDocument: { uri } });
  }

  request<T>(method: string, params: unknown, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(new Error(`clangd ${method} was cancelled.`));
    const cancellation = new CancellationTokenSource();
    try {
      return this.bounded(this.live().sendRequest<T>(method, params, cancellation.token), method, this.requestTimeoutMs, signal, () => cancellation.cancel()).finally(() => cancellation.dispose());
    } catch (error) {
      cancellation.dispose();
      return Promise.reject(error);
    }
  }

  private notify(method: string, params: unknown): Promise<void> {
    try {
      return this.bounded(this.live().sendNotification(method, params), method, this.requestTimeoutMs);
    } catch (error) {
      return Promise.reject(error);
    }
  }

  private live(): MessageConnection {
    if (this.failure) throw this.failure;
    if (!this.ready || !this.connection) throw new Error('clangd has not started.');
    return this.connection;
  }

  private bounded<T>(work: Promise<T>, method: string, timeoutMs: number, signal?: AbortSignal, cancel?: () => void): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let finished = false;
      const finish = (error?: Error, value?: T) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        this.pending.delete(fail);
        if (error) reject(error);
        else resolve(value as T);
      };
      const fail = (error: Error) => finish(error);
      const abort = () => {
        cancel?.();
        reject(new Error(`clangd ${method} was cancelled.`));
        // Keep the deadline until clangd answers cancellation, so an ignored request cannot leak forever.
      };
      const timer = setTimeout(() => {
        cancel?.();
        this.stop(new Error(`clangd ${method} timed out after ${timeoutMs} ms.`));
      }, timeoutMs);
      this.pending.add(fail);
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
      work.then((value) => finish(undefined, value), (error: unknown) => finish(error instanceof Error ? error : new Error(String(error))));
    });
  }

  private stop(error: Error): void {
    if (this.failure) return;
    this.failure = error;
    this.ready = false;
    for (const fail of [...this.pending]) fail(error);
    this.connection?.dispose();
    this.connection = null;
    const child = this.child;
    this.child = null;
    if (child && child.exitCode === null && child.signalCode === null) child.kill();
    if (!this.disposed) this.options.onExit?.(error);
  }

  dispose(): void {
    this.disposed = true;
    this.stop(new Error('clangd client was disposed.'));
  }
}
