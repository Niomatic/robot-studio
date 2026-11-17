import { describe, expect, it } from 'vitest';
import { isJobAbort, Jobs, type JobContext } from './Jobs';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
/** Work that runs until it is released or aborted, as a fill or a check does. */
function held() {
  let release!: (value: string) => void;
  const result = new Promise<string>((resolve) => { release = resolve; });
  return { release, work: async (job: JobContext) => Promise.race([result, new Promise<never>((_, reject) => job.signal.addEventListener('abort', () => reject(job.signal.reason), { once: true }))]) };
}

describe('Jobs', () => {
  it('lists a job while it runs, with its progress, and forgets it when it ends', async () => {
    const jobs = new Jobs(), changes: number[] = [];
    jobs.on('change', () => changes.push(jobs.list.length));
    const a = held();
    const done = jobs.run({ key: 'pcb.fill:PCB1', label: 'Filling copper pours', place: 'pcb' }, async (job) => { job.progress(.5, 'KiCad fills'); return a.work(job); });
    await tick();
    expect(jobs.list).toEqual([expect.objectContaining({ key: 'pcb.fill:PCB1', label: 'Filling copper pours', place: 'pcb', progress: .5, detail: 'KiCad fills', cancellable: false })]);
    a.release('filled');
    expect(await done).toBe('filled');
    expect(jobs.list).toEqual([]);
    expect(changes.at(-1)).toBe(0);
  });

  it('aborts the running job when a newer one of the same key starts, and keeps only the newer in the list', async () => {
    const jobs = new Jobs(), first = held(), second = held();
    const older = jobs.run({ key: 'diagnostics', label: 'Checking the design' }, first.work);
    await tick();
    const newer = jobs.run({ key: 'diagnostics', label: 'Checking the design' }, second.work);
    await expect(older).rejects.toSatisfy(isJobAbort);
    expect(jobs.list).toHaveLength(1);
    second.release('fresh');
    expect(await newer).toBe('fresh');
    expect(jobs.list).toEqual([]);
  });

  it('leaves jobs of other keys alone', async () => {
    const jobs = new Jobs(), a = held(), b = held();
    const one = jobs.run({ key: 'pcb.fill:PCB1', label: 'Fill one' }, a.work), two = jobs.run({ key: 'pcb.fill:PCB2', label: 'Fill two' }, b.work);
    await tick();
    expect(jobs.list.map((job) => job.key)).toEqual(['pcb.fill:PCB1', 'pcb.fill:PCB2']);
    a.release('1'); b.release('2');
    expect(await Promise.all([one, two])).toEqual(['1', '2']);
  });

  it('debounces quick repeats into the last one, which alone runs', async () => {
    const jobs = new Jobs(), ran: number[] = [];
    const calls = [1, 2, 3].map((n) => jobs.run({ key: 'pcb.check', label: 'Checking', debounceMs: 30 }, async () => { ran.push(n); return n; }));
    const settled = await Promise.allSettled(calls);
    expect(ran).toEqual([3]);
    expect(settled.slice(0, 2).every((item) => item.status === 'rejected' && isJobAbort(item.reason))).toBe(true);
    expect(settled[2]).toEqual({ status: 'fulfilled', value: 3 });
  });

  it('queues a job that must not be torn halfway behind the one before', async () => {
    const jobs = new Jobs(), order: string[] = [], first = held();
    const a = jobs.run({ key: 'pcb.commit', label: 'Storing', mode: 'queue' }, async (job) => { order.push('a start'); const value = await first.work(job); order.push('a end'); return value; });
    await tick();
    const b = jobs.run({ key: 'pcb.commit', label: 'Storing', mode: 'queue' }, async () => { order.push('b'); return 'b'; });
    await tick(10);
    expect(order).toEqual(['a start']);
    first.release('a');
    expect(await Promise.all([a, b])).toEqual(['a', 'b']);
    expect(order).toEqual(['a start', 'a end', 'b']);
  });

  it('is stopped by the person only when it may be, and by the signal it was given', async () => {
    const jobs = new Jobs(), a = held(), b = held(), session = new AbortController();
    const fixed = jobs.run({ key: 'commit', label: 'Storing' }, a.work);
    const stoppable = jobs.run({ key: 'fill', label: 'Filling', cancellable: true }, b.work);
    await tick();
    const [commit, fill] = jobs.list;
    expect(jobs.cancel(commit.id)).toBe(false);
    expect(jobs.cancel(fill.id)).toBe(true);
    await expect(stoppable).rejects.toSatisfy(isJobAbort);
    a.release('kept');
    expect(await fixed).toBe('kept');
    const c = held();
    const owned = jobs.run({ key: 'route', label: 'Routing', signal: session.signal }, c.work);
    await tick();
    session.abort();
    await expect(owned).rejects.toBeDefined();
    expect(jobs.list).toEqual([]);
  });

  it('reports what a failing job threw, and forgets it', async () => {
    const jobs = new Jobs();
    await expect(jobs.run({ key: 'x', label: 'X' }, async () => { throw new Error('KiCad is missing.'); })).rejects.toThrow('KiCad is missing.');
    expect(jobs.list).toEqual([]);
  });
});
