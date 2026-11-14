import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createMessageConnection, type MessageConnection } from 'vscode-jsonrpc/node.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClangdClient, type ClangdDiagnostics } from './ClangdClient';

vi.mock('node:child_process', async (original) => {
  const actual = await original<typeof import('node:child_process')>();
  return { ...actual, spawn: vi.fn(actual.spawn) };
});

const executable = join(process.cwd(), '.tools', 'clangd_23.1.0', 'bin', 'clangd.exe');
const temporaryRoot = realpathSync.native(tmpdir());
const clients: ClangdClient[] = [];
const servers: MessageConnection[] = [];
const directories: string[] = [];
const temporary = () => {
  const dir = mkdtempSync(join(temporaryRoot, 'robot-studio-clangd-'));
  directories.push(dir);
  return dir;
};
const client = (path: string, root: string, options?: ConstructorParameters<typeof ClangdClient>[2]) => {
  const instance = new ClangdClient(path, root, options);
  clients.push(instance);
  return instance;
};

afterEach(async () => {
  clients.splice(0).forEach((instance) => instance.dispose());
  servers.splice(0).forEach((server) => server.dispose());
  for (const dir of directories.splice(0)) {
    if (!dir.startsWith(join(temporaryRoot, 'robot-studio-clangd-'))) throw new Error('Unexpected test cleanup path.');
    await vi.waitFor(() => rmSync(dir, { recursive: true, force: true }), { timeout: 3000 });
  }
  vi.mocked(spawn).mockClear();
});

function fakeServer() {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(),
    exitCode: null as number | null, signalCode: null as NodeJS.Signals | null,
    kill: vi.fn(() => true),
  });
  const server = createMessageConnection(child.stdin, child.stdout);
  servers.push(server);
  server.onRequest('initialize', (params: { capabilities: { general: { positionEncodings: string[] } } }) => {
    expect(params.capabilities.general.positionEncodings).toEqual(['utf-16']);
    return { capabilities: { positionEncoding: 'utf-16' } };
  });
  server.listen();
  vi.mocked(spawn).mockReturnValueOnce(child as unknown as ChildProcessWithoutNullStreams);
  queueMicrotask(() => child.emit('spawn'));
  return { child, server };
}

describe('clangd JSON-RPC process transport', () => {
  it('bounds an ignored request, kills the process and rejects every pending request', async () => {
    const { child, server } = fakeServer();
    server.onRequest('test/hang', () => new Promise(() => undefined));
    const exits: Error[] = [];
    const instance = client('trusted-clangd.exe', temporary(), { requestTimeoutMs: 50, onExit: (error) => exits.push(error) });
    await instance.start();
    const first = instance.request('test/hang', {});
    const second = instance.request('test/hang', {});
    await expect(first).rejects.toThrow(/timed out/);
    await expect(second).rejects.toThrow(/timed out/);
    expect(child.kill).toHaveBeenCalledTimes(1);
    expect(exits).toHaveLength(1);
    await expect(instance.request('test/hang', {})).rejects.toThrow(/timed out/);
  });

  it('rejects pending work when the process crashes and rejects host edit requests', async () => {
    const { child, server } = fakeServer();
    let arrived = false;
    server.onRequest('test/hang', () => { arrived = true; return new Promise(() => undefined); });
    const instance = client('trusted-clangd.exe', temporary());
    await instance.start();
    await expect(server.sendRequest('workspace/applyEdit', { edit: { changes: {} } })).rejects.toMatchObject({ code: -32601 });
    const pending = instance.request('test/hang', {});
    await vi.waitFor(() => expect(arrived).toBe(true));
    child.exitCode = 3;
    child.emit('exit', 3, null);
    await expect(pending).rejects.toThrow(/clangd exited \(3\)/);
    await expect(instance.start()).rejects.toThrow(/clangd exited/);
  });

  it('sends protocol cancellation and disposes a live process without invoking its crash callback', async () => {
    const { child, server } = fakeServer();
    let arrived = false;
    let cancelled = false;
    server.onRequest('test/hang', (_params, token) => {
      arrived = true;
      return new Promise((resolve) => token.onCancellationRequested(() => { cancelled = true; resolve(null); }));
    });
    const onExit = vi.fn();
    const instance = client('trusted-clangd.exe', temporary(), { onExit });
    await instance.start();
    const controller = new AbortController();
    const pending = instance.request('test/hang', {}, controller.signal);
    await vi.waitFor(() => expect(arrived).toBe(true));
    controller.abort();
    await expect(pending).rejects.toThrow(/cancelled/);
    await vi.waitFor(() => expect(cancelled).toBe(true));
    instance.dispose();
    expect(child.kill).toHaveBeenCalledTimes(1);
    expect(onExit).not.toHaveBeenCalled();
  });

  it('bounds startup if initialize never answers', async () => {
    const { child, server } = fakeServer();
    server.onRequest('initialize', () => new Promise(() => undefined));
    const instance = client('trusted-clangd.exe', temporary(), { startupTimeoutMs: 50 });
    await expect(instance.start()).rejects.toThrow(/initialize timed out/);
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it('reports an unavailable executable and refuses work before initialization', async () => {
    const root = temporary();
    const instance = client(join(root, 'missing-clangd.exe'), root);
    await expect(instance.open('file:///main.cpp', '')).rejects.toThrow(/has not started/);
    await expect(instance.start()).rejects.toThrow(/could not start/);
    await expect(instance.request('textDocument/completion', {})).rejects.toThrow(/could not start/);
  });

  it('requests a forced clangd rebuild only when dependencies changed', async () => {
    const { server } = fakeServer();
    const changes: unknown[] = [];
    server.onNotification('textDocument/didChange', (params) => changes.push(params));
    const instance = client('trusted-clangd.exe', temporary());
    await instance.start();
    const uri = 'file:///main.cpp';
    await instance.change(uri, 'int main() {}', 2);
    await instance.change(uri, 'int main() {}', 3, true);
    await vi.waitFor(() => expect(changes).toHaveLength(2));
    expect(changes).toEqual([
      { textDocument: { uri, version: 2 }, contentChanges: [{ text: 'int main() {}' }], wantDiagnostics: true },
      { textDocument: { uri, version: 3 }, contentChanges: [{ text: 'int main() {}' }], wantDiagnostics: true, forceRebuild: true },
    ]);
  });

  it.skipIf(!existsSync(executable))('completes a project header, finds a definition and publishes diagnostics with the actual pinned binary', async () => {
    const root = temporary();
    const file = join(root, 'main.cpp');
    const header = join(root, 'robot.h');
    const source = '#include "robot.h"\nint main() {\n  Rover robot;\n  robot.motorAngle = stepCount();\n  return robot.motorAngle;\n}\n';
    writeFileSync(header, '#pragma once\nstruct Rover { int motorAngle; void moveLeg(); };\ninline int stepCount() { return 42; }\n');
    writeFileSync(file, source);
    writeFileSync(join(root, 'compile_commands.json'), JSON.stringify([{ directory: root, file, arguments: ['clang++', '-std=c++17', '-I', root, '-c', file] }]));
    const diagnostics: ClangdDiagnostics[] = [];
    const instance = client(executable, root, { onDiagnostics: (params) => diagnostics.push(params), requestTimeoutMs: 10_000 });
    await instance.start();
    const actualProcess = vi.mocked(spawn).mock.results.at(-1)!.value as ChildProcessWithoutNullStreams;
    const uri = pathToFileURL(file).href;
    await instance.open(uri, source);
    // didOpen queues parsing; completion may otherwise use a keyword-only fallback before the first AST.
    await instance.request('textDocument/documentSymbol', { textDocument: { uri } });
    const completion = await instance.request<{ items: { label: string; insertTextFormat?: number }[] }>('textDocument/completion', { textDocument: { uri }, position: { line: 3, character: 8 } });
    expect(completion.items.some((item) => item.label.includes('motorAngle'))).toBe(true);
    expect(completion.items.every((item) => item.insertTextFormat !== 2)).toBe(true);
    const definitions = await instance.request<{ uri: string; range: { start: { line: number } } }[]>('textDocument/definition', { textDocument: { uri }, position: { line: 3, character: source.split('\n')[3].indexOf('stepCount') + 2 } });
    expect(definitions.some((definition) => fileURLToPath(definition.uri).toLowerCase() === header.toLowerCase() && definition.range.start.line === 2)).toBe(true);
    await instance.change(uri, source.replace('return robot.motorAngle;', 'return missing_motor;'), 2);
    await vi.waitFor(() => expect(diagnostics.some((entry) => entry.version === 2 && entry.diagnostics.some((diagnostic) => diagnostic.message.includes('missing_motor') && diagnostic.severity === 1 && diagnostic.range.start.line === 4))).toBe(true), { timeout: 5000 });
    await instance.change(uri, source, 3);
    await vi.waitFor(() => expect(diagnostics.some((entry) => entry.version === 3 && entry.diagnostics.length === 0)).toBe(true), { timeout: 5000 });
    await instance.close(uri);
    instance.dispose();
    await vi.waitFor(() => expect(actualProcess.exitCode !== null || actualProcess.signalCode !== null).toBe(true), { timeout: 3000 });
    expect(vi.mocked(spawn).mock.calls.at(-1)?.[2]).toMatchObject({ shell: false, windowsHide: true, cwd: root });
  }, 20_000);
});
