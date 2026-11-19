import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startServer, type StudioServer } from './http';

/** The person's notes reach an agent with every answer until it takes them (brief 204): a private server, driven as an agent would. */

let dataDir: string;
let server: StudioServer;
let client: Client;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-notes-'));
  server = await startServer({ dataDir, version: 'test', port: 0 });
  client = new Client({ name: 'e2e', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
});

afterAll(async () => {
  await client.close();
  await server.close();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* Windows may hold the folder a moment */ }
});

const answer = async (name: string, args: Record<string, unknown> = {}) => {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text?: string }[] };
  const blocks = r.content.filter((c) => c.type === 'text').map((c) => c.text ?? '');
  const notes = blocks.slice(1).map((text) => JSON.parse(text)).find((b) => b.user_annotations)?.user_annotations;
  return { isError: !!r.isError, own: blocks[0], notes };
};

it('carries every queued note with each answer until the agent takes it, and keeps notes out of Undo', async () => {
  const store = server.store;
  expect((await answer('list_windows')).notes).toBeUndefined();
  // The window writes two notes: as it sends them, with the place in front as the history's scope.
  const part = store.dispatch({ type: 'part.add', moduleId: 'bearing.ball.625zz' }, 'ui', 'assembly') as { id: string };
  store.dispatch({ type: 'annotation.add', text: 'Use a sealed bearing here', place: 'assembly', target: { kind: 'part', ids: [part.id], label: `${part.id} · 625ZZ` } }, 'ui', 'assembly');
  store.dispatch({ type: 'annotation.add', text: 'Name this net SDA', place: 'schematic', target: { kind: 'net', ids: ['N1'], label: 'Net N1' } }, 'ui', 'schematic');

  // A note is no step of a place's history: Undo takes the part back and leaves the notes.
  expect(store.state.history.assembly).toEqual({ undo: 1, redo: 0 });
  store.undo('ui', 'assembly');
  expect(store.project.parts).toHaveLength(0);
  expect(store.project.annotations).toHaveLength(2);
  store.redo('ui', 'assembly');

  // Any tool's answer carries them, after its own answer, which keeps its shape.
  const first = await answer('list_windows');
  expect(JSON.parse(first.own)).toEqual(expect.any(Object));
  expect(first.notes.queued.map((n: { id: string }) => n.id)).toEqual(['AN1', 'AN2']);
  expect(first.notes.queued[0]).toEqual(expect.objectContaining({ text: 'Use a sealed bearing here', about: `Robot › ${part.id} · 625ZZ`, target: { kind: 'part', ids: [part.id] } }));
  expect(store.project.annotations!.every((note) => note.sentAt)).toBe(true);
  // Errors carry them too.
  const failed = await answer('get_part', { partId: 'NOPE' });
  expect(failed.isError).toBe(true);
  expect(failed.notes.queued).toHaveLength(2);

  // The agent takes one: it leaves the queue, the other is still carried.
  const took = await answer('acknowledge_annotations', { ids: ['AN1'], status: 'received' });
  expect(JSON.parse(took.own)).toEqual({ received: ['AN1'], queued: ['AN2'] });
  expect(took.notes.queued.map((n: { id: string }) => n.id)).toEqual(['AN2']);
  expect((await answer('list_annotations')).notes).toBeUndefined();
  expect(JSON.parse((await answer('list_annotations', { status: 'taken' })).own).notes).toEqual([expect.objectContaining({ id: 'AN1', status: 'received' })]);

  // Done with a reply, and the second taken: nothing is carried any more.
  await answer('acknowledge_annotations', { ids: ['AN1'], status: 'done', reply: 'Swapped for a 625-2RS.' });
  const last = await answer('acknowledge_annotations', { ids: ['AN2'], status: 'working' });
  expect(last.notes).toBeUndefined();
  expect(store.project.annotations!.find((n) => n.id === 'AN1')).toEqual(expect.objectContaining({ status: 'done', reply: 'Swapped for a 625-2RS.' }));
  expect((await answer('acknowledge_annotations', { ids: ['AN7'], status: 'done' })).isError).toBe(true);
  expect(store.state.history.assembly).toEqual({ undo: 1, redo: 0 });
});
