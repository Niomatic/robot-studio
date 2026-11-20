import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { WebSocket } from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ServerPush } from '@core/protocol';
import type { WindowView } from '@core/windows';
import { startServer, type StudioServer } from '../http';

/**
 * Several windows on one private server (brief 115): sockets stand in for the windows, a
 * recording shell for the desktop app. Nothing here opens a real window.
 */

let dataDir: string;
let server: StudioServer;
let agent: Client;
const shell: string[] = [];

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-windows-'));
  server = await startServer({
    dataDir,
    version: 'test',
    port: 0,
    hooks: {
      openWindow: (view: WindowView, atCursor: boolean) => shell.push(`open ${JSON.stringify(view)}${atCursor ? ' at cursor' : ''}`),
      focusWindow: (id) => shell.push(`focus ${id}`),
      closeWindow: (id) => shell.push(`close ${id}`),
      captureScreenshot: async (_width, workspace, window) => ({ data: Buffer.from(`${window}|${workspace ?? ''}`), mimeType: 'image/jpeg' }),
    },
  });
  agent = new Client({ name: 'windows', version: '1' });
  await agent.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
});

afterAll(async () => {
  await agent.close();
  await server.close();
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* Windows may still hold the watched folder for a moment */
  }
});

type Push = Exclude<ServerPush, { type: 'reply' }>;

/** A window: a socket that says what it shows, keeps what it is told, and can ask. */
async function openWindow(view?: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ui${view ? `?view=${encodeURIComponent(view)}` : ''}`);
  const told: Push[] = [];
  const replies = new Map<number, (reply: any) => void>();
  let seq = 0;
  ws.on('message', (data) => {
    const msg = JSON.parse(String(data));
    if (msg.type === 'reply') replies.get(msg.id)?.(msg);
    else told.push(msg);
  });
  await once(ws, 'open');
  const win = {
    told,
    ask: (method: string, params?: unknown) =>
      new Promise<any>((resolve, reject) => {
        const id = ++seq;
        replies.set(id, (reply) => (reply.ok ? resolve(reply.result) : reject(new Error(reply.error))));
        ws.send(JSON.stringify({ id, method, params }));
      }),
    /** The last message of a kind; a round trip first, so everything sent before it has arrived. */
    last: async <T extends Push['type']>(type: T) => {
      await win.ask('hello');
      return told.filter((m): m is Extract<Push, { type: T }> => m.type === type).at(-1);
    },
    close: async () => {
      ws.close();
      await once(ws, 'close');
    },
  };
  await win.last('hello');
  return win;
}

async function tool<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = (await agent.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text?: string; data?: string }[] };
  const text = r.content.find((c) => c.type === 'text')?.text ?? '';
  if (r.isError) throw new Error(text);
  return (text ? JSON.parse(text) : r.content[0]) as T;
}

describe('windows of their own', () => {
  it('a place taken out is shown in its window, and the main window leaves it', async () => {
    const main = await openWindow();
    await main.ask('ui.update', { workspace: 'schematic' });
    expect(server.store.ui.workspace).toBe('schematic');

    const schematic = await openWindow('place:schematic');
    expect((await main.last('windows'))?.windows).toEqual([{ id: 'place:schematic', view: { place: 'schematic' } }]);
    // The main window was on Schematic: it goes back to Robot.
    expect((await main.last('ui'))?.ui.workspace).toBe('assembly');
    expect(await tool('list_windows')).toEqual([{ id: 'main', workspace: 'assembly' }, { id: 'place:schematic', view: { place: 'schematic' } }]);
    expect((await tool('get_ui_state')).windows).toHaveLength(1);

    // An agent that asks for Schematic gets it in that window: the main window keeps its place, and nothing is raised.
    shell.length = 0;
    main.told.length = 0;
    await tool('set_ui_state', { workspace: 'schematic', schematicSection: 'actuators' });
    expect((await schematic.last('goto'))?.workspace).toBe('schematic');
    expect(server.store.ui).toMatchObject({ workspace: 'assembly', schematicSection: 'actuators' });
    expect((await main.last('ui'))?.ui.workspace).toBe('assembly');
    expect(shell).toEqual([]);

    // A person who asks for it from the main window has that window brought forward.
    await main.ask('window.show', { workspace: 'schematic' });
    expect(shell).toEqual(['focus place:schematic']);
    // capture_view of a place captures the window that shows it.
    expect(Buffer.from((await tool('capture_view', { workspace: 'schematic' })).data, 'base64').toString()).toBe('place:schematic|schematic');
    expect(Buffer.from((await tool('capture_view', { workspace: 'motion' })).data, 'base64').toString()).toBe('main|motion');

    // Closed, the place is the main window's again.
    await schematic.close();
    expect((await main.last('windows'))?.windows).toEqual([]);
    await tool('set_ui_state', { workspace: 'schematic' });
    expect(server.store.ui.workspace).toBe('schematic');
    await main.close();
  });

  it('windows share what they show of the robot, and each keeps its place', async () => {
    const part = server.store.dispatch({ type: 'part.add', moduleId: 'controller.arduino-nano', position: [0, 0, 0] }, 'test').id as string;
    const main = await openWindow();
    await main.ask('ui.update', { workspace: 'assembly' });
    const motion = await openWindow('place:motion');

    // Picked in the Motion window, selected in the main one — which stays where it is.
    await motion.ask('ui.update', { selection: [part], workspace: 'pcb' });
    const shared = await main.last('ui');
    expect(shared).toMatchObject({ from: 'window', ui: { selection: [part], workspace: 'assembly' } });
    // What a window reports is not sent back to it.
    expect(motion.told.filter((m) => m.type === 'ui' && m.from === 'window')).toEqual([]);

    await main.ask('ui.update', { theme: 'light' });
    expect((await motion.last('ui'))?.ui).toMatchObject({ theme: 'light', selection: [part] });
    await main.ask('ui.update', { theme: 'dark' });

    // From the Motion window "Open in Code" goes to the main window, with the line.
    shell.length = 0;
    await motion.ask('window.show', { workspace: 'code', code: { partId: part, path: 'main.ino', line: 12 } });
    expect(await main.last('goto')).toEqual({ type: 'goto', workspace: 'code', code: { partId: part, path: 'main.ino', line: 12 } });
    expect(server.store.ui.workspace).toBe('code');
    expect(shell).toEqual(['focus main']);

    // "Back into the main window": the window is closed, and the main one shows its place.
    shell.length = 0;
    await motion.ask('window.dock');
    expect((await motion.last('close'))?.type).toBe('close');
    expect(shell).toEqual(['close place:motion', 'focus main']);
    expect(server.store.ui.workspace).toBe('motion');
    await expect(main.ask('window.dock')).rejects.toThrow(/main window/);
    await motion.close();
    await main.close();
  });

  it('opens and closes windows for a person and for an agent, and refuses what cannot be a window', async () => {
    const part = server.store.project.parts[0].id;
    const main = await openWindow();
    shell.length = 0;

    await main.ask('window.open', { view: 'place:pcb', atCursor: true });
    expect(await tool('open_window', { file: { partId: part, path: 'main.ino' } })).toEqual({ id: `file:${part}:main.ino`, view: { file: { partId: part, path: 'main.ino' } } });
    expect(shell).toEqual(['open {"place":"pcb"} at cursor', `open {"file":{"partId":"${part}","path":"main.ino"}}`]);

    await expect(main.ask('window.open', { view: 'place:controls' })).rejects.toThrow(/Not something a window can show/);
    await expect(tool('open_window', { file: { partId: 'NOPE', path: 'main.ino' } })).rejects.toThrow(/no part NOPE/);
    await expect(tool('open_window', {})).rejects.toThrow(/exactly one of place, file, assembly, part, drawing or board/);
    await expect(tool('open_window', { place: 'pcb', part })).rejects.toThrow(/exactly one of/);
    await expect(tool('close_window', { id: 'place:pcb' })).rejects.toThrow(/No window/);

    // Eight places out: the ninth has to stay in the main window.
    const out = await Promise.all(['assembly', 'motion', 'schematic', 'pcb', 'code', 'ai', 'mechanical', 'project'].map((p) => openWindow(`place:${p}`)));
    expect(server.store.ui.workspace).toBe('build');
    await expect(tool('open_window', { place: 'build' })).rejects.toThrow(/has to stay in the main window/);
    // One that is out already is only brought forward.
    shell.length = 0;
    await tool('open_window', { place: 'pcb' });
    expect(shell).toEqual(['open {"place":"pcb"}']);

    // A file's window does not take the Code place with it, and an agent closes any of them.
    const file = await openWindow(`file:${part}:main.ino`);
    expect(await tool('close_window', { id: `file:${part}:main.ino` })).toEqual({ closed: `file:${part}:main.ino` });
    expect((await file.last('close'))?.type).toBe('close');
    for (const win of [...out, file, main]) await win.close();
    expect(await tool('list_windows')).toEqual([{ id: 'main', workspace: 'build' }]);
  });

  it('opens a sub-assembly or a part to be edited by itself, and leaves the Robot place in the main window (brief 175)', async () => {
    const main = await openWindow();
    await main.ask('ui.update', { workspace: 'assembly' });
    const part = server.store.project.parts.find((p) => !p.route)!.id;
    const { id: assembly } = await main.ask('dispatch', { cmd: { type: 'assembly.create', name: 'Edited alone' } });
    shell.length = 0;

    // A person asks from a window (the hierarchy in a part's menu, or in its Details); an agent with open_window.
    await main.ask('window.open', { view: `assembly:${assembly}` });
    expect(await tool('open_window', { part })).toEqual({ id: `part:${part}`, view: { part } });
    expect(shell).toEqual([`open {"assembly":"${assembly}"}`, `open {"part":"${part}"}`]);
    await expect(tool('open_window', { assembly: 'A999' })).rejects.toThrow(/no sub-assembly A999/);
    await expect(tool('open_window', { part: 'NOPE' })).rejects.toThrow(/no part NOPE/);
    const wire = server.store.project.parts.find((p) => p.route);
    if (wire) await expect(tool('open_window', { part: wire.id })).rejects.toThrow(/is a wire/);

    // The windows count like any other, and take no place with them: Robot stays where it was.
    const editor = await openWindow(`assembly:${assembly}`);
    const alone = await openWindow(`part:${part}`);
    expect(server.store.ui.workspace).toBe('assembly');
    expect((await tool<{ id: string }[]>('list_windows')).map((w) => w.id)).toEqual(['main', `assembly:${assembly}`, `part:${part}`]);
    // Which sub-assembly such a window is opened on is its own: the server is not told, so the main window does not follow.
    expect(server.store.ui.focus).toBeNull();

    // Back into the main window: the window closes, and the robot shows what it edited — the sub-assembly opened, the part selected.
    shell.length = 0;
    await editor.ask('window.dock');
    expect((await editor.last('close'))?.type).toBe('close');
    expect(server.store.ui.focus).toBe(assembly);
    await alone.ask('window.dock');
    expect((await alone.last('close'))?.type).toBe('close');
    expect(server.store.ui.selection).toEqual([part]);
    expect(shell).toEqual([`close assembly:${assembly}`, 'focus main', `close part:${part}`, 'focus main']);

    await main.ask('dispatch', { cmd: { type: 'assembly.remove', id: assembly } });
    for (const win of [editor, alone, main]) await win.close();
  });
});
