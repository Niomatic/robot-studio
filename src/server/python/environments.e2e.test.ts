import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { WebSocket } from 'ws';
import { expect, it } from 'vitest';
import type { ApprovalRequest, PythonInterpreterInfo, ServerPush } from '@core/protocol';
import type { PythonEnvironment, PythonEnvironmentState } from '@core/pythonEnvironment';
import { startServer } from '../http';
import { runProcess } from '../firmware/process';

it('shares one environment between projects through MCP and asks before a package download', async ({ skip }) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'robot-environment-mcp-'));
  const server = await startServer({ dataDir, port: 0, version: 'test' });
  const agent = new Client({ name: 'environment-test', version: '1' });
  let window: WebSocket | undefined;
  const call = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
    const reply = await agent.callTool({ name, arguments: args });
    const body = (reply.content as { text: string }[])[0].text;
    if (reply.isError) throw new Error(body);
    return JSON.parse(body) as T;
  };
  try {
    await agent.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
    const { system } = await call<{ system: { list: PythonInterpreterInfo[] } }>('list_python_environments');
    const base = system.list[0];
    if (!base || (await runProcess(base.path, ['-I', '-c', 'import ensurepip, venv'], { timeoutMs: 8000 })).code !== 0) return skip();

    const environment = await call<PythonEnvironment>('create_python_environment', { name: 'Shared Robotics', path: base.path });
    expect(environment).toMatchObject({ kind: 'managed', available: true, version: base.version });
    const select = () => call('set_settings', { scope: 'project', values: { 'code.environment': environment.id } });
    const active = () => call<{ projectEnvironmentId: string | null } & PythonEnvironmentState>('list_python_environments');
    const first = await call<{ file: string }>('new_project', { name: 'First Robot' });
    await select();
    expect((await active()).projectEnvironmentId).toBe(environment.id);
    const second = await call<{ file: string }>('new_project', { name: 'Second Robot' });
    expect((await active()).projectEnvironmentId).toBeNull();
    await select();
    expect((await active()).projectEnvironmentId).toBe(environment.id);
    expect(first.file).not.toBe(second.file);
    server.store.openFile(first.file, 'test');
    expect(await active()).toMatchObject({ projectEnvironmentId: environment.id, environments: [environment] });

    window = new WebSocket(`ws://127.0.0.1:${server.port}/ui`);
    await once(window, 'open');
    const approval = new Promise<ApprovalRequest>((resolve) => {
      window!.on('message', (data) => {
        const message = JSON.parse(String(data)) as ServerPush;
        if (message.type === 'approvals' && message.requests[0]) resolve(message.requests[0]);
      });
    });
    const installing = call('install_python_package', { id: environment.id, packageSpec: 'numpy' }).catch((error: Error) => error.message);
    const request = await approval;
    window.send(JSON.stringify({ id: 1, method: 'approval.answer', params: { id: request.id, allow: false } }));
    expect(request).toMatchObject({ kind: 'python-package', title: 'Install numpy in Shared Robotics' });
    expect(await installing).toMatch(/did not approve/);

    await call('remove_python_environment', { id: environment.id });
    expect(await active()).toMatchObject({ environments: [], projectEnvironmentId: environment.id });
    expect(await call('list_python_interpreters')).toMatchObject({ chosen: null, problem: expect.stringContaining('environment') });
  } finally {
    window?.terminate();
    await agent.close();
    await server.close();
    try {
      rmSync(dataDir, { recursive: true, force: true });
    } catch {
      // Windows file watchers can briefly hold a disposable project folder.
    }
  }
}, 60_000);
