import { EventEmitter } from 'node:events';

/** How soon a wire is wanted: one asked for by name, one a window is showing, any other. */
export const RANK = { named: 0, shown: 1, other: 2 } as const;
export type Rank = (typeof RANK)[keyof typeof RANK];

/** A wire to be worked on: the name its answer is kept under, the plan it is `index` of, and how many points it has. */
export interface Ask<P> {
  key: string;
  plan: P;
  index: number;
  points: number;
}

interface Waiting<P> extends Ask<P> {
  /** Who wants it, and how soon. A wire nobody wants any more is not worked on. */
  askers: Map<string, Rank>;
  /** As soon as the one who wants it soonest. */
  rank: Rank;
  seq: number;
}

const soonest = (askers: Map<string, Rank>): Rank => Math.min(...askers.values()) as Rank;

export interface WireQueueOptions<P, R> {
  /** Portions worked on at once: the threads there are for it. */
  lanes: number;
  /** Points of wire in a portion: about a second of work, far below the time limit of the thread that does it. */
  portion: number;
  /** Does the work for the wires `indices` of a plan: one answer for each. */
  work(plan: P, indices: number[], urgent: boolean): Promise<R[]>;
  /** The answer for a wire: kept from now on, whatever becomes of the rest. */
  done(key: string, answer: R): void;
}

/** Failures remembered, so that a wire that cannot be worked on is not tried again with every question. */
const FAILURES_KEPT = 2000;

/**
 * The wires waiting for a piece of work: to be laid by physics, to be measured against the solids. A robot of
 * hundreds of long wires takes minutes of one thread, so its wires are never one job: each waits here under the name
 * of what its answer depends on, is worked on in a portion of about a second with other wires of its plan, and its
 * answer is kept the moment its portion ends. A wire asked for by name goes first, then what a window shows, then the
 * rest. Every asker says what it wants now; what nobody wants any more — the pose a window showed a moment ago — is
 * dropped. Emits "tick" whenever something has changed for those who wait.
 */
export class WireQueue<P, R> extends EventEmitter {
  private waiting = new Map<string, Waiting<P>>();
  private flying = new Set<string>();
  private failures = new Map<string, string>();
  private active = 0;
  private seq = 0;
  /** Of this burst — since the queue was last empty: wires asked for, and wires done. */
  private asked = 0;
  private finished = 0;

  constructor(private options: WireQueueOptions<P, R>) {
    super();
    this.setMaxListeners(0);
  }

  /**
   * `asker` wants these wires worked on, and — of what is waiting — nothing else: its interest in every other
   * waiting wire ends. A wire that failed before is tried again.
   */
  want(asker: string, rank: Rank, asks: Ask<P>[]): void {
    const wanted = new Set(asks.map((ask) => ask.key));
    let dropped = false;
    for (const [key, item] of this.waiting) {
      if (wanted.has(key) || !item.askers.delete(asker)) continue;
      if (item.askers.size) {
        item.rank = soonest(item.askers);
        continue;
      }
      this.waiting.delete(key);
      this.asked--;
      dropped = true;
    }
    for (const ask of asks) {
      if (this.flying.has(ask.key)) continue;
      const item = this.waiting.get(ask.key);
      if (item) {
        item.askers.set(asker, rank);
        item.rank = soonest(item.askers);
        continue;
      }
      this.failures.delete(ask.key);
      this.waiting.set(ask.key, { ...ask, rank, askers: new Map([[asker, rank]]), seq: ++this.seq });
      this.asked++;
    }
    if (dropped) this.changed();
    this.pump();
  }

  /** `asker` wants nothing any more (a window that closed, a check that was overtaken). */
  drop(asker: string): void {
    this.want(asker, RANK.other, []);
  }

  /** Waiting or being worked on. */
  holds(key: string): boolean {
    return this.waiting.has(key) || this.flying.has(key);
  }

  /** Why a wire has no answer, when it was tried and failed. */
  failure(key: string): string | undefined {
    return this.failures.get(key);
  }

  get busy(): boolean {
    return this.active > 0 || this.waiting.size > 0;
  }

  get progress(): { done: number; total: number } {
    return { done: this.finished, total: this.asked };
  }

  /** Resolves when something has changed: a portion ended, or wires were dropped. */
  tick(): Promise<void> {
    return new Promise((resolve) => this.once('tick', resolve));
  }

  private changed(): void {
    if (!this.busy) this.asked = this.finished = 0;
    this.emit('tick');
  }

  private pump(): void {
    while (this.active < this.options.lanes && this.waiting.size) {
      const order = [...this.waiting.values()].sort((a, b) => a.rank - b.rank || a.seq - b.seq);
      const first = order[0];
      // With it go the wires of its plan that are wanted as soon, until the portion is full.
      const portion = [first];
      let points = first.points;
      for (let i = 1; i < order.length && points < this.options.portion; i++) {
        const item = order[i];
        if (item.plan !== first.plan || item.rank !== first.rank) continue;
        portion.push(item);
        points += item.points;
      }
      for (const item of portion) {
        this.waiting.delete(item.key);
        this.flying.add(item.key);
      }
      this.active++;
      void Promise.resolve()
        .then(() => this.options.work(first.plan, portion.map((item) => item.index), first.rank === RANK.named))
        .then((answers) => portion.forEach((item, k) => this.options.done(item.key, answers[k])))
        .catch((e) => {
          if (this.failures.size > FAILURES_KEPT) this.failures.clear();
          for (const item of portion) this.failures.set(item.key, e instanceof Error ? e.message : String(e));
        })
        .finally(() => {
          for (const item of portion) this.flying.delete(item.key);
          this.active--;
          this.finished += portion.length;
          this.changed();
          this.pump();
        });
    }
  }
}
