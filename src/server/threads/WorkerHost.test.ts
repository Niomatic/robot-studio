import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WorkerHost } from './WorkerHost';

/** A stand-in engine: it answers, takes its time, never comes back, fails, or dies — whatever it is asked. */
const ENGINE = `
const { parentPort, threadId } = require('node:worker_threads');
parentPort.on('message', ({ id, method, args }) => {
  const answer = (result) => parentPort.postMessage({ id, ok: true, result });
  if (method === 'echo') answer(args[0]);
  else if (method === 'thread') answer(threadId);
  else if (method === 'sleep') setTimeout(() => answer(args[0]), args[0]);
  else if (method === 'spin') for (;;) {}
  else if (method === 'refuse') parentPort.postMessage({ id, ok: false, error: 'not that' });
  else if (method === 'crash') throw new Error('boom');
  else if (method === 'leave') process.exit(0);
});
`;

let dir: string;
let file: string;
const host = (timeoutMs = 5000, recycleAfter?: number, idleMs?: number) => new WorkerHost({ file, what: 'The engine', timeoutMs, recycleAfter, idleMs });
const outcome = (p: Promise<unknown>) => p.then((value) => ({ value }), (e: Error) => ({ error: e.message }));

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'robot-studio-host-'));
  file = join(dir, 'engine.cjs');
  writeFileSync(file, ENGINE);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('a heavy engine in a worker thread', () => {
  it('answers requests in the order they were asked, and one put first ahead of those waiting', async () => {
    const h = host();
    const order: unknown[] = [];
    const note = (p: Promise<unknown>) => p.then((v) => order.push(v));
    // The worker is on "a" when the others are asked: they wait, and "urgent" goes ahead of them.
    const all = [note(h.call('sleep', [60]).then(() => 'a')), note(h.call('echo', ['b'])), note(h.call('echo', ['c'])), note(h.call('echo', ['urgent'], { first: true }))];
    expect(h.load).toBe(4);
    await Promise.all(all);
    expect(order).toEqual(['a', 'urgent', 'b', 'c']);
    expect(h.load).toBe(0);
  });

  it('gives every request its time from the moment the worker starts on it, not while it waits its turn', async () => {
    const h = host(400);
    // Three requests of 250 ms each, asked together: the last has waited 500 ms when its turn comes, and still has its 400.
    expect(await Promise.all([h.call('sleep', [250]), h.call('sleep', [250]), h.call('sleep', [250])])).toEqual([250, 250, 250]);
  });

  it('fails only the request that ran too long: those waiting behind it are answered by a fresh worker', async () => {
    const h = host(300);
    const before = await h.call('thread', []);
    const [stuck, next, after] = await Promise.all([outcome(h.call('spin', [])), outcome(h.call('echo', ['next'])), outcome(h.call('thread', []))]);
    expect(stuck).toEqual({ error: 'The engine did not finish within 0.3 s and was stopped.' });
    expect(next).toEqual({ value: 'next' });
    expect((after as { value: number }).value).not.toBe(before);
    // And it goes on answering.
    expect(await h.call('echo', ['later'])).toBe('later');
  });

  it('passes on what the engine refuses, and survives an engine that crashes or leaves', async () => {
    const h = host();
    expect(await outcome(h.call('refuse', []))).toEqual({ error: 'not that' });
    const [crashed, then] = await Promise.all([outcome(h.call('crash', [])), outcome(h.call('echo', ['still here']))]);
    expect(crashed).toEqual({ error: 'The engine crashed: boom' });
    expect(then).toEqual({ value: 'still here' });
    const [left, again] = await Promise.all([outcome(h.call('leave', [])), outcome(h.call('echo', ['and again']))]);
    expect(left).toEqual({ error: 'The engine stopped unexpectedly.' });
    expect(again).toEqual({ value: 'and again' });
  });

  it('fails a request that cannot be handed over by itself', async () => {
    const h = host();
    const [bad, good] = await Promise.all([outcome(h.call('echo', [() => 1])), outcome(h.call('echo', ['fine']))]);
    expect((bad as { error: string }).error).toMatch(/could not be cloned/);
    expect(good).toEqual({ value: 'fine' });
  });

  it('lets an idle worker go after the time it is given, and starts a fresh one when asked again', async () => {
    const h = host(5000, undefined, 80);
    const first = await h.call('thread', []);
    expect(await h.call('thread', [])).toBe(first);
    await new Promise((done) => setTimeout(done, 250));
    expect(await h.call('thread', [])).not.toBe(first);
  });

  it('replaces the worker after the number of requests it is given', async () => {
    const h = host(5000, 2);
    const threads = [await h.call('thread', []), await h.call('thread', []), await h.call('thread', [])];
    expect(threads[1]).toBe(threads[0]);
    expect(threads[2]).not.toBe(threads[0]);
  });
});
