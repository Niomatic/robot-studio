import { describe, expect, it } from 'vitest';
import { RANK, WireQueue, type Ask } from './WireQueue';

/** A queue whose work is done by hand: every portion waits until the test finishes or fails it. */
function harness(lanes = 1, portion = 100) {
  const started: { plan: string; indices: number[]; urgent: boolean; finish(): void; fail(why: string): void }[] = [];
  const kept = new Map<string, string>();
  const queue = new WireQueue<string, string>({
    lanes,
    portion,
    work: (plan, indices, urgent) => new Promise((resolve, reject) => started.push({ plan, indices, urgent, finish: () => resolve(indices.map((i) => `${plan}#${i}`)), fail: (why) => reject(new Error(why)) })),
    done: (key, answer) => kept.set(key, answer),
  });
  return { queue, started, kept };
}
const asks = (plan: string, indices: number[], points = 40): Ask<string>[] => indices.map((index) => ({ key: `${plan}/${index}`, plan, index, points }));
/** Lets the queue's own promises run. */
const turn = () => new Promise<void>((resolve) => setImmediate(resolve));

describe('the wires waiting for a piece of work', () => {
  it('hands them over a portion at a time and keeps each answer the moment its portion ends', async () => {
    const { queue, started, kept } = harness();
    queue.want('diagnostics', RANK.other, asks('p', [0, 1, 2, 3, 4]));
    await turn();
    // 40 points a wire, 100 a portion: three wires fill one, and only one portion is out on one lane.
    expect(started.map((s) => s.indices)).toEqual([[0, 1, 2]]);
    expect(queue.progress).toEqual({ done: 0, total: 5 });
    expect(queue.holds('p/0')).toBe(true);
    expect(queue.holds('p/4')).toBe(true);
    const ticked = queue.tick();
    started[0].finish();
    await ticked;
    expect([...kept.keys()]).toEqual(['p/0', 'p/1', 'p/2']);
    expect(queue.holds('p/0')).toBe(false);
    expect(queue.progress).toEqual({ done: 3, total: 5 });
    await turn();
    expect(started[1].indices).toEqual([3, 4]);
    started[1].finish();
    await queue.tick();
    expect(kept.size).toBe(5);
    expect(queue.busy).toBe(false);
    // The next burst counts from nothing.
    expect(queue.progress).toEqual({ done: 0, total: 0 });
  });

  it('works on as many portions at once as it has lanes, and gives a long wire a portion to itself', async () => {
    const { queue, started } = harness(2);
    queue.want('diagnostics', RANK.other, [...asks('p', [0], 500), ...asks('p', [1, 2, 3, 4, 5, 6])]);
    await turn();
    expect(started.map((s) => s.indices)).toEqual([[0], [1, 2, 3]]);
    started[1].finish();
    await queue.tick();
    await turn();
    expect(started.map((s) => s.indices)).toEqual([[0], [1, 2, 3], [4, 5, 6]]);
  });

  it('takes a wire asked for by name first, then what a window shows, then the rest', async () => {
    const { queue, started } = harness();
    queue.want('diagnostics', RANK.other, asks('p', [0, 1, 2, 3, 4, 5]));
    await turn();
    queue.want('window:1', RANK.shown, asks('q', [0, 1]));
    queue.want('named:1', RANK.named, asks('p', [5]));
    for (let i = 0; i < 4; i++) {
      started[i].finish();
      await queue.tick();
      await turn();
    }
    // The portion that was out goes on; then the named wire by itself and urgent, the window's pose, and the rest of the first plan.
    expect(started.map((s) => [s.plan, s.indices, s.urgent])).toEqual([['p', [0, 1, 2], false], ['p', [5], true], ['q', [0, 1], false], ['p', [3, 4], false]]);
  });

  it('drops what only an asker\'s earlier question wanted, and keeps what somebody else wants too', async () => {
    const { queue, started } = harness();
    queue.want('window:1', RANK.shown, asks('pose1', [0, 1, 2, 3, 4, 5]));
    queue.want('diagnostics', RANK.other, asks('pose1', [5]));
    await turn();
    // The window shows another pose: of the first, the portion that is out goes on, wire 5 is still the check's, 3 and 4 are nobody's.
    const dropped = queue.tick();
    queue.want('window:1', RANK.shown, asks('pose2', [0]));
    await dropped;
    expect(queue.holds('pose1/3')).toBe(false);
    expect(queue.holds('pose1/4')).toBe(false);
    expect(queue.holds('pose1/5')).toBe(true);
    expect(queue.holds('pose1/0')).toBe(true);
    expect(queue.progress.total).toBe(5);
    started[0].finish();
    await queue.tick();
    await turn();
    expect(started[1]).toMatchObject({ plan: 'pose2', indices: [0] });
    // A window that closes takes its question with it.
    queue.drop('window:1');
    started[1].finish();
    await queue.tick();
    await turn();
    expect(started[2]).toMatchObject({ plan: 'pose1', indices: [5] });
  });

  it('remembers why a portion failed, goes on with the others, and tries a wire again when it is asked for again', async () => {
    const { queue, started, kept } = harness();
    queue.want('diagnostics', RANK.other, asks('p', [0, 1, 2, 3]));
    await turn();
    started[0].fail('The background computation crashed: out of memory');
    await queue.tick();
    expect(queue.failure('p/0')).toBe('The background computation crashed: out of memory');
    expect(queue.holds('p/0')).toBe(false);
    await turn();
    started[1].finish();
    await queue.tick();
    expect([...kept.keys()]).toEqual(['p/3']);
    queue.want('diagnostics', RANK.other, asks('p', [0]));
    expect(queue.failure('p/0')).toBeUndefined();
    await turn();
    started[2].finish();
    await queue.tick();
    expect(kept.get('p/0')).toBe('p#0');
  });
});
