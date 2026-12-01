import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { WebSocket } from 'ws';
import { expect, it } from 'vitest';
import { startServer } from '../http';

let gitAvailable = false;
try {
  execFileSync('git', ['--version'], { windowsHide: true });
  gitAvailable = true;
} catch { /* local Git is optional */ }

it.skipIf(!gitAvailable)('records and reads one project history through UI and MCP', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-versions-e2e-'));
  const server = await startServer({ dataDir, version: 'test', port: 0 });
  const agent = new Client({ name: 'versions-test', version: '1' });
  const ui = new WebSocket(`ws://127.0.0.1:${server.port}/ui`);
  let changes = 0;
  ui.on('message', (data) => {
    if (JSON.parse(String(data)).type === 'project-versions') changes++;
  });
  let requestId = 0;
  const ask = <T>(method: string, params?: unknown): Promise<T> => new Promise((resolve, reject) => {
    const id = ++requestId;
    const receive = (data: Buffer) => {
      const message = JSON.parse(String(data));
      if (message.type !== 'reply' || message.id !== id) return;
      ui.off('message', receive);
      if (message.ok) resolve(message.result);
      else reject(new Error(message.error));
    };
    ui.on('message', receive);
    ui.send(JSON.stringify({ id, method, params }));
  });
  const call = async <T>(name: string, args = {}) => {
    const reply = await agent.callTool({ name, arguments: args });
    const text = (reply.content as { type: string; text?: string }[])[0]?.text ?? '';
    if (reply.isError) throw new Error(text);
    return JSON.parse(text) as T;
  };
  type Status = { state: string; projectId: string; revision: number; history: { summary: string; id: string }[] };
  const target = ({ projectId, revision }: Status) => ({ projectId, revision });

  try {
    await Promise.all([once(ui, 'open'), agent.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)))]);
    const original = await call<Status>('get_project_versions');
    expect(original.state).toBe('disabled');
    expect(existsSync(server.store.filePath)).toBe(false);
    const enabled = await ask<Status>('project.version.initialize', target(original));
    expect(enabled).toMatchObject({ state: 'ready', branch: 'main', history: [] });
    writeFileSync(join(server.store.folderPath, 'notes-outside-project.txt'), 'Keep this outside Git');

    await call('set_project_info', { name: 'Revision from MCP' });
    await expect(ask('project.version.commit', { ...target(enabled), message: 'Stale request' })).rejects.toThrow('project changed');
    const current = await ask<Status>('project.version.status');
    const checkpoint = await call<{ id: string; created: boolean }>('checkpoint_project', { ...target(current), message: 'Robot revision', expected: { branch: 'main', head: null } });
    expect(checkpoint.created).toBe(true);
    const listed = await ask<Status>('project.version.status');
    expect(listed.history).toMatchObject([{ id: checkpoint.id, summary: 'Robot revision' }]);
    const badRemote = { ...target(listed), url: 'https://robot:fixture-secret@github.com/robot/fixture.git', branch: 'main' };
    await expect(ask('project.version.testRemote', badRemote)).rejects.toThrow('without a password');
    await expect(call('test_project_git_remote', badRemote)).rejects.toThrow('without a password');
    expect(JSON.stringify(server.store.activity)).not.toContain('fixture-secret');
    expect(changes).toBe(2);
    const git = (args: string[]) => {
      const gitDir = join(server.store.folderPath, '.robotstudio', 'versions.git');
      return execFileSync('git', [`--git-dir=${gitDir}`, ...args], { encoding: 'utf8', windowsHide: true });
    };
    expect(JSON.parse(git(['show', 'main:project.rsproj'])).project.name).toBe('Revision from MCP');
    expect(git(['ls-tree', '-r', '--name-only', 'main'])).not.toContain('notes-outside-project.txt');

    const { id: partId } = await call<{ id: string }>('add_part', { moduleId: 'controller.arduino-nano' });
    const file = 'lib/driver.h';
    const path = `code/${partId}/${file}`;
    await call('write_firmware', { partId, path: file, content: '#define SPEED 7\n' });
    await call('set_firmware_target', { partId, port: 'COM7' });
    const reviewTarget = target(await ask<Status>('project.version.status'));
    const codeScope = { ...reviewTarget, scope: 'code' };
    const working = await call<{ branch: string; head: string; changes: { path: string }[] }>('get_project_git_changes', codeScope);
    expect(working).toMatchObject({ branch: 'main', head: checkpoint.id });
    expect(working.changes.map((change) => change.path)).toEqual(expect.arrayContaining([path, 'code/targets.json']));
    expect(working.changes.every((change) => change.path.startsWith('code/'))).toBe(true);
    expect(await ask('project.version.diff', { ...codeScope, path })).toMatchObject({ path, status: 'added', patch: expect.stringContaining('+#define SPEED 7') });
    await expect(ask('project.version.diff', { ...codeScope, path: 'mechanical/assembly.json' })).rejects.toThrow('outside the Code workspace');
    const expected = { branch: working.branch, head: working.head };
    await expect(ask('project.version.commit', { ...reviewTarget, message: 'Stale Git base', expected: { ...expected, head: null } })).rejects.toThrow('Git branch or commit changed');
    await expect(ask('project.version.commit', { ...reviewTarget, message: 'Stale branch', expected: { ...expected, branch: 'another' } })).rejects.toThrow('Git branch or commit changed');
    const codeCommit = await ask<{ id: string }>('project.version.commit', { ...reviewTarget, message: 'Add controller and firmware', expected });
    expect(git(['show', `${codeCommit.id}:${path}`])).toBe('#define SPEED 7\n');
    expect(git(['show', `${codeCommit.id}:mechanical/assembly.json`])).toContain(`"id": "${partId}"`);
    expect(await ask('project.version.changes', { ...codeScope, commit: codeCommit.id })).toMatchObject({ changes: working.changes });
    // Areas and changed lines (brief 271): the same counts for the working change and the commit that recorded it.
    const counted = await ask<{ changes: { path: string; area: string; added?: number; deleted?: number }[] }>('project.version.changes', { ...reviewTarget, commit: codeCommit.id, stats: true });
    expect(counted.changes.find((change) => change.path === path)).toMatchObject({ area: 'code', added: 1, deleted: 0 });
    expect(counted.changes.find((change) => change.path === 'mechanical/assembly.json')).toMatchObject({ area: 'mechanical', added: expect.any(Number) });

    await call('set_project_info', { name: 'Design change after code' });
    const updated = await call<Status>('get_project_versions');
    const designCommit = await call<{ id: string }>('checkpoint_project', { ...target(updated), message: 'Design only' });
    const history = { ...target(updated), offset: 0 };
    expect(await call('get_project_git_history', { ...history, scope: 'code' })).toMatchObject({ history: [{ id: codeCommit.id }], more: false });
    expect(await ask('project.version.history', { ...history, scope: 'code', offset: 1 })).toEqual({ history: [], more: false });
    expect(await ask('project.version.history', history)).toMatchObject({ history: [{ id: designCommit.id }, { id: codeCommit.id }, { id: checkpoint.id }] });
    await ask('project.version.createBranch', { ...target(updated), branch: 'gripper' });
    await call('set_project_info', { name: 'On the gripper branch' });
    const branched = await call<Status>('get_project_versions');
    const gripper = await call<{ id: string }>('checkpoint_project', { ...target(branched), message: 'Gripper idea' });
    const graph = await call<{ commits: { id: string; parents: string[] }[]; more: boolean }>('get_project_git_graph', { ...target(branched), offset: 0 });
    expect(graph.more).toBe(false);
    expect(graph.commits.map(({ id, parents }) => [id, parents])).toEqual([
      [gripper.id, [designCommit.id]], [designCommit.id, [codeCommit.id]], [codeCommit.id, [checkpoint.id]], [checkpoint.id, []],
    ]);
    const live = await ask<Status>('project.version.status');
    const edited = await ask<{ changes: { path: string; area: string; added?: number; deleted?: number }[] }>('project.version.changes', { ...target(live), stats: true });
    expect(edited.changes).toEqual([]);
    await call('set_project_info', { name: 'Working edit' });
    const dirty = await ask<{ changes: { path: string; area: string; added?: number; deleted?: number }[] }>('project.version.changes', { ...target(await ask<Status>('project.version.status')), stats: true });
    expect(dirty.changes).toEqual([{ path: 'project.rsproj', status: 'modified', binary: false, area: 'project', added: 2, deleted: 2 }]);
    await call('delete_firmware', { partId, path: file });
    const deletion = { ...target(await ask<Status>('project.version.status')), scope: 'code' };
    expect(await ask('project.version.changes', deletion)).toMatchObject({ changes: [{ path, status: 'deleted' }] });
    expect(await call('get_project_git_diff', { ...deletion, commit: codeCommit.id, path })).toMatchObject({ path, status: 'added', patch: expect.stringContaining('+#define SPEED 7') });

    await call('new_project', { name: 'Different robot' });
    expect(await ask<Status>('project.version.status')).toMatchObject({ state: 'disabled', history: [] });
    await expect(call('checkpoint_project', { ...target(listed), message: 'Wrong robot' })).rejects.toThrow('project changed');

  } finally {
    try {
      if (ui.readyState === WebSocket.OPEN) ui.close();
      await agent.close();
    } finally {
      await server.close();
      rmSync(dataDir, { recursive: true, force: true });
    }
  }
}, 30_000);
