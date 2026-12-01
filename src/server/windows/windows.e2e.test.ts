import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { WebSocket } from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ServerPush } from '@core/protocol';
import { buildTemplateModule } from '@core/templates';
import { defaultSectionView } from '@core/view/section';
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
  it('opens a new part draft without creating a definition or taking Parts out of the main window', async () => {
    const main = await openWindow();
    await main.ask('ui.update', { workspace: 'mechanical' });
    const revision = server.store.rev;
    const view = { id: 'new-design:local-draft', view: { newDesign: 'local-draft' } };
    expect(await main.ask('window.open', { view: view.id })).toEqual(view);
    const remote = await tool('open_window', { newDesign: true });
    expect(remote.id).toMatch(/^new-design:[a-f0-9-]{36}$/);
    expect(remote.id).not.toBe(view.id);
    const draft = await openWindow(view.id);
    const another = await openWindow(remote.id);
    try {
      expect((await main.last('windows'))?.windows).toEqual([view, remote]);
      expect(server.store.ui.workspace).toBe('mechanical');
      expect(server.store.rev).toBe(revision);
      await draft.ask('window.dock');
      expect((await draft.last('close'))?.type).toBe('close');
      expect(server.store.rev).toBe(revision);
    } finally {
      await draft.close();
      await another.close();
      await main.close();
    }
  });

  it('routes Parts reveal and placement to Robot without adding a part before the placement command', async () => {
    const main = await openWindow();
    const robot = await openWindow('place:assembly');
    const { filePath } = server.store;
    const module = buildTemplateModule({ template: 'plate', name: 'Window placement plate', material: 'pla' });
    try {
      await main.ask('dispatch', { cmd: { type: 'module.define', module } });
      const first = await main.ask('dispatch', { cmd: { type: 'part.add', moduleId: module.id, position: [-55, 12, 24] } });
      const second = await main.ask('dispatch', { cmd: { type: 'part.add', moduleId: module.id, position: [132, 14, 8] } });
      const count = server.store.project.parts.length;
      const reveal = { kind: 'show', filePath, ids: [first.id, second.id] };
      await main.ask('window.show', { workspace: 'assembly', robot: reveal });
      expect(await robot.last('goto')).toMatchObject({ workspace: 'assembly', robot: reveal });
      expect(await main.last('goto')).toBeUndefined();
      robot.told.length = 0;
      expect(await tool('set_ui_state', { revealInRobot: reveal.ids })).toMatchObject({ selection: reveal.ids });
      expect(await robot.last('goto')).toMatchObject({ workspace: 'assembly', robot: reveal });
      await expect(tool('set_ui_state', { revealInRobot: ['NOPE'] })).rejects.toThrow(/part IDs from the open project/);
      const placement = { kind: 'place', filePath, moduleId: module.id };
      await main.ask('window.show', { workspace: 'assembly', robot: placement });
      expect(await robot.last('goto')).toMatchObject({ workspace: 'assembly', robot: placement });
      expect(server.store.project.parts).toHaveLength(count);
      const cmd = { type: 'part.add', moduleId: module.id, position: [155, 243, 62] };
      await expect(robot.ask('dispatch', { cmd, filePath: 'another project' })).rejects.toThrow('The open project changed');
      expect(server.store.project.parts).toHaveLength(count);
      const added = await robot.ask('dispatch', { cmd, filePath });
      expect(server.store.project.parts).toHaveLength(count + 1);
      expect(server.store.project.parts.find((part) => part.id === added.id)?.position).toEqual(cmd.position);
    } finally {
      const ids = server.store.project.parts.filter((part) => part.moduleId === module.id).map((part) => part.id);
      if (ids.length) await robot.ask('dispatch', { cmd: { type: 'part.remove', ids } });
      if (server.store.project.customModules.some((def) => def.id === module.id)) await robot.ask('dispatch', { cmd: { type: 'module.remove', id: module.id } });
      await main.ask('ui.update', { selection: [] });
      await robot.close();
      await main.close();
    }
  });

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
    await expect(tool('open_window', {})).rejects.toThrow(/exactly one of place, file, assembly, part, design, newDesign, drawing, board or sourceControl/);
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

  it('opens Source Control by itself and docks it to the Project place (brief 271)', async () => {
    const main = await openWindow();
    shell.length = 0;
    expect(await tool('open_window', { sourceControl: true })).toEqual({ id: 'source-control', view: { sourceControl: true } });
    expect(shell).toEqual(['open {"sourceControl":true}']);
    const git = await openWindow('source-control');
    expect((await tool<{ id: string }[]>('list_windows')).map((w) => w.id)).toEqual(['main', 'source-control']);
    shell.length = 0;
    await git.ask('window.dock');
    expect((await git.last('close'))?.type).toBe('close');
    expect(server.store.ui.workspace).toBe('project');
    expect(shell).toEqual(['close source-control', 'focus main']);
    for (const win of [git, main]) await win.close();
  });

  it('opens an unplaced design and saves changes to the shared module with its own undo history', async () => {
    const main = await openWindow();
    await main.ask('ui.update', { workspace: 'mechanical' });
    const source = buildTemplateModule({ template: 'plate', id: 'test.design-window' });
    await main.ask('dispatch', { cmd: { type: 'module.define', module: source } });
    const key = `design:${source.id}`;
    const scope = `edit:${key}`;
    shell.length = 0;
    expect(await tool('open_window', { design: source.id })).toEqual({ id: key, view: { design: source.id } });
    expect(shell).toEqual([`open {"design":"${source.id}"}`]);
    await expect(tool('open_window', { design: 'missing.part' })).rejects.toThrow(/no editable part design/);

    const design = await openWindow(key);
    expect(server.store.ui.workspace).toBe('mechanical');
    const first = await main.ask('dispatch', { cmd: { type: 'part.add', moduleId: source.id } });
    const second = await main.ask('dispatch', { cmd: { type: 'part.add', moduleId: source.id } });
    const module = { ...source, parametric: undefined, geometry: { primitives: [] }, solid: { features: [{ op: 'box', size: [14, 8, 6] }] } };
    const changed = await design.ask('solid.define', { module });
    expect(changed.usedBy).toEqual([first.id, second.id]);
    expect(changed.volume_mm3).toBeCloseTo(672);
    expect(server.store.project.parts.filter((part) => part.moduleId === source.id)).toHaveLength(2);
    expect(server.store.lookup(source.id)?.solid?.derived?.bounds).toEqual({ min: [-7, -4, -3], max: [7, 4, 3] });
    await design.ask('undo', { scope });
    expect(server.store.lookup(source.id)?.parametric?.template).toBe('plate');
    await design.ask('redo', { scope });
    expect(server.store.lookup(source.id)?.solid?.derived?.volume_mm3).toBeCloseTo(672);

    await design.ask('window.dock');
    expect(server.store.ui.workspace).toBe('mechanical');
    await design.close();
    await main.close();
  });

  it('shares temporary section settings by viewport and sends one look-normal request', async () => {
    const { id } = server.store.dispatch({ type: 'part.add', moduleId: 'controller.arduino-nano' }, 'test');
    const target = `part:${id}`;
    const main = await openWindow();
    const part = await openWindow(target);
    const before = server.store.project;
    const revision = server.store.rev;
    try {
      const first = { axis: 'y', offset: 11.5, rotation: [20, -35, 90], flipped: true };
      const second = { ...first, axis: 'z', reference: { origin: [2, 3, 4], normal: [0, 0, 1] } };
      const robot = { enabled: true, planes: [first, second], activeIndex: 1, mode: 'corner', showCap: false };
      expect(await tool('set_ui_state', { workspace: 'assembly', sectionView: robot })).toMatchObject({ sectionViews: { robot } });

      const section = { ...defaultSectionView(), enabled: true, showPlane: false };
      await part.ask('ui.update', { sectionViews: { [target]: section }, sectionProjectId: before.id });
      expect((await main.last('ui'))?.ui.sectionViews).toMatchObject({ robot, [target]: section });

      await tool('set_ui_state', { sectionView: { target, showCap: false, look: 0 } });
      expect(await part.last('view')).toEqual({ type: 'view', action: 'section-look', target, index: 0 });
      expect((await tool('get_ui_state')).sectionViews).toMatchObject({ robot, [target]: { ...section, showCap: false } });

      await expect(tool('set_ui_state', { workspace: 'pcb', sectionView: { target, activeIndex: 2 } })).rejects.toThrow(/Section plane 3 does not exist/);
      await expect(tool('set_ui_state', { sectionView: { target, planes: [{ ...second, reference: { origin: [0, 0, 0], normal: [0, 0, 0] } }] } })).rejects.toThrow();
      await expect(part.ask('ui.update', { sectionViews: { 'place:pcb': section } })).rejects.toThrow(/mechanical section viewport/);
      await expect(part.ask('ui.update', { sectionViews: { [target]: section }, sectionProjectId: 'old' })).rejects.toThrow(/project changed/);
      expect(server.store.ui.workspace).toBe('assembly');
      expect(server.store.project).toBe(before);
      expect(server.store.rev).toBe(revision);

      await tool('set_ui_state', { sectionView: { target, reset: true } });
      expect((await main.last('ui'))?.ui.sectionViews?.[target]).toEqual(defaultSectionView());
      await expect(tool('set_ui_state', { sectionView: { target, look: 0 } })).rejects.toThrow(/Enable Section View/);
      server.store.newProject('Next viewport test project', 'test');
      expect((await main.last('ui'))?.ui.sectionViews).toEqual({});
    } finally {
      await part.close();
      await main.close();
    }
  });
});
