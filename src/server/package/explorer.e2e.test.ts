import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { startServer, type StudioServer } from '../http';

let dataDir: string;
let server: StudioServer;
const revealed: { path: string; kind: string }[] = [];

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-project-explorer-'));
  server = await startServer({
    dataDir, version: 'test', port: 0,
    hooks: { revealProjectEntry: (path, kind) => { revealed.push({ path, kind }); } },
  });
});

afterAll(async () => {
  await server?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

async function openWindow() {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ui`);
  await once(ws, 'open');
  let sequence = 0;
  const ask = (method: string, params: unknown) => new Promise<{ path: string }>((resolve, reject) => {
    const id = ++sequence;
    const reply = (data: Buffer) => {
      const message = JSON.parse(String(data));
      if (message.type !== 'reply' || message.id !== id) return;
      ws.off('message', reply);
      if (message.ok) resolve(message.result);
      else reject(new Error(message.error));
    };
    ws.on('message', reply);
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { ask, close: async () => { ws.close(); await once(ws, 'close'); } };
}

describe('the project Explorer', () => {
  it('reveals the current manifest file and opens its folder, including pending autosave', async () => {
    const main = await openWindow();
    try {
      const { store } = server;
      store.newProject('Explorer fixture', 'test');
      const moduleId = BUILTIN_CATALOG.find((part) => part.programmable)!.id;
      const partId = store.dispatch({ type: 'part.add', moduleId }, 'test').id as string;
      store.dispatch({ type: 'firmware.write', partId, path: 'lib/control.h', content: '#pragma once\n' }, 'test');
      const path = `code/${partId}/lib/control.h`;
      expect(existsSync(join(store.folderPath, path))).toBe(false);

      revealed.length = 0;
      const target = { projectId: store.project.id, revision: store.rev };
      const file = await main.ask('project.revealEntry', { ...target, path, kind: 'file' });
      const folder = await main.ask('project.revealEntry', { ...target, path: `code/${partId}/lib`, kind: 'folder' });
      const root = realpathSync.native(store.folderPath);
      await expect(main.ask('project.revealEntry', { ...target, path: '', kind: 'folder' })).resolves.toEqual({ path: root });
      expect(file.path).toBe(join(root, 'code', partId, 'lib', 'control.h'));
      expect(folder.path).toBe(join(root, 'code', partId, 'lib'));
      expect(revealed).toEqual([
        { path: file.path, kind: 'file' },
        { path: folder.path, kind: 'folder' },
        { path: root, kind: 'folder' },
      ]);

      writeFileSync(join(root, 'other.txt'), 'Not listed in the project manifest');
      await expect(main.ask('project.revealEntry', { ...target, path: 'other.txt', kind: 'file' })).rejects.toThrow(/current project/);
      await expect(main.ask('project.revealEntry', { ...target, path: '../outside', kind: 'folder' })).rejects.toThrow(/inside the project folder/);
      await expect(main.ask('project.revealEntry', { ...target, path, kind: 'folder' })).rejects.toThrow(/current project/);
      await expect(main.ask('project.revealEntry', { ...target, revision: target.revision - 1, path, kind: 'file' })).rejects.toThrow(/project has changed/);
      rmSync(file.path);
      await expect(main.ask('project.revealEntry', { ...target, path, kind: 'file' })).rejects.toThrow(/missing on disk/);
      expect(revealed).toHaveLength(3);
    } finally {
      await main.close();
    }
  });

  it('refuses to reveal an entry that redirects outside the project', async ({ skip }) => {
    const { store } = server;
    store.newProject('Explorer link fixture', 'test');
    const outside = join(dataDir, 'outside-explorer-package');
    mkdirSync(outside);
    writeFileSync(join(outside, 'robot.js'), '// Owned by a different directory');
    mkdirSync(join(store.folderPath, 'extensions'));
    try {
      symlinkSync(outside, join(store.folderPath, 'extensions', 'launch'), process.platform === 'win32' ? 'junction' : 'dir');
    } catch (error) {
      if (process.platform === 'win32' && (error as NodeJS.ErrnoException).code === 'EPERM') return skip('The filesystem does not allow directory junctions.');
      throw error;
    }
    store.dispatch({ type: 'extension.set', id: 'launch', title: 'Launch', files: ['robot.js'] }, 'test');
    const main = await openWindow();
    try {
      revealed.length = 0;
      const target = { projectId: store.project.id, revision: store.rev };
      await expect(main.ask('project.revealEntry', { ...target, path: 'extensions/launch', kind: 'folder' })).rejects.toThrow(/symbolic link/);
      await expect(main.ask('project.revealEntry', { ...target, path: 'extensions/launch/robot.js', kind: 'file' })).rejects.toThrow(/symbolic link/);
      expect(revealed).toHaveLength(0);
    } finally {
      await main.close();
    }
  });
});
