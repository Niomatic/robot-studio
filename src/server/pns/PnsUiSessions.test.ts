import { expect, it, vi } from 'vitest';
import { PnsUiSessions } from './PnsUiSessions';

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }

it('closes only sessions begun by this window and remains safe when a process already ended', async () => {
  const cancel = vi.fn((id: string) => { if (id === 'ended') throw new Error('Session ended'); });
  const window = new PnsUiSessions(cancel), otherWindow = new PnsUiSessions(cancel);
  await window.run('pcb.native.begin', {}, () => ({ sessionId: 'ended' }));
  await window.run('pcb.native.drag', {}, () => ({ sessionId: 'active' }));
  await otherWindow.run('pcb.native.begin', {}, () => ({ sessionId: 'another-window' }));
  window.close(); window.close();
  expect(cancel.mock.calls.map(([id]) => id)).toEqual(['ended', 'active']);
  otherWindow.close();
  expect(cancel).toHaveBeenLastCalledWith('another-window');
});

it.each(['pcb.native.begin', 'pcb.native.drag'])('cancels every late %s result and starts no new process after the window closes', async (method) => {
  const cancel = vi.fn(), window = new PnsUiSessions(cancel);
  const starts = Array.from({ length: 4 }, () => deferred<{ sessionId: string }>());
  const pending = starts.map((start) => window.run(method, {}, () => start.promise));
  const settled = Promise.allSettled(pending);
  window.close();
  starts.forEach((start, i) => start.resolve({ sessionId: 'late-' + i }));
  expect((await settled).every((result) => result.status === 'rejected' && /disconnected/.test(String(result.reason)))).toBe(true);
  expect(cancel.mock.calls.map(([id]) => id)).toEqual(['late-0', 'late-1', 'late-2', 'late-3']);
  const work = vi.fn(() => ({ sessionId: 'must-not-start' }));
  await expect(window.run(method, {}, work)).rejects.toThrow(/disconnected/);
  expect(work).not.toHaveBeenCalled();
});

it('releases committed and explicitly cancelled sessions but retains failed finishes for close cleanup', async () => {
  const cancel = vi.fn(), window = new PnsUiSessions(cancel);
  for (const id of ['committed', 'cancelled', 'blocked', 'errored']) await window.run('pcb.native.begin', {}, () => ({ sessionId: id }));
  await window.run('pcb.native.finish', { sessionId: 'committed' }, () => ({ ok: true }));
  await window.run('pcb.native.step', { sessionId: 'cancelled', operation: 'cancel' }, () => ({}));
  await window.run('pcb.native.finish', { sessionId: 'blocked' }, () => ({ ok: false }));
  await expect(window.run('pcb.native.finish', { sessionId: 'errored' }, () => { throw new Error('Check failed'); })).rejects.toThrow('Check failed');
  window.close();
  expect(cancel.mock.calls.map(([id]) => id)).toEqual(['blocked', 'errored']);
});

it('passes other replies through without taking ownership of an MCP or unrelated session', async () => {
  const cancel = vi.fn(), window = new PnsUiSessions(cancel);
  const result = { sessionId: 'mcp-session', candidate: { status: 'routing' } };
  expect(await window.run('pcb.native.step', { sessionId: 'mcp-session', operation: 'move' }, () => result)).toBe(result);
  expect(await window.run('get_project', {}, () => ({ id: 'P1' }))).toEqual({ id: 'P1' });
  window.close();
  expect(cancel).not.toHaveBeenCalled();
});

it('releases an expired owned drag session even when its explicit cancel rejects', async () => {
  const cancel = vi.fn(), window = new PnsUiSessions(cancel);
  await window.run('pcb.native.drag', {}, () => ({ sessionId: 'expired' }));
  await expect(window.run('pcb.native.step', { sessionId: 'expired', operation: 'cancel' }, () => { throw new Error('Session ended'); })).rejects.toThrow('Session ended');
  window.close(); expect(cancel).not.toHaveBeenCalled();
});
