import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';

export type PnsOperation = 'hello' | 'init' | 'start' | 'start-drag' | 'move' | 'fix' | 'via' | 'back' | 'flip' | 'configure' | 'cancel' | 'checkpoint' | 'restore' | 'measure';
const MAX_MESSAGE = 16 * 1024 * 1024;

/** A session owns one native router process; a failed or abandoned session cannot edit the project. */
export class PnsProcess {
  private child: ChildProcessWithoutNullStreams;
  private seq = 0;
  private pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }>();
  private stopped = false;
  private stderr = '';

  constructor(file: string, args: string[] = [], private timeoutMs = 10000) {
    this.child = spawn(file, args, { shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let received = 0;
    this.child.stdout.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received > MAX_MESSAGE) this.fail(new Error('The native router exceeded its response limit.'));
    });
    createInterface({ input: this.child.stdout, crlfDelay: Infinity }).on('line', (line) => {
      received = 0;
      if (this.stopped) return;
      try {
        const reply = JSON.parse(line) as { id: number; ok: boolean; result?: unknown; error?: string };
        if (!Number.isSafeInteger(reply.id) || typeof reply.ok !== 'boolean') throw new Error('Invalid native router reply.');
        const waiter = this.pending.get(reply.id);
        if (!waiter) throw new Error('Unexpected native router reply.');
        this.pending.delete(reply.id); clearTimeout(waiter.timer);
        if (reply.ok) waiter.resolve(reply.result);
        else waiter.reject(new Error(typeof reply.error === 'string' ? reply.error.slice(0, 2000) : 'The native router rejected the operation.'));
      } catch (cause) { this.fail(cause instanceof Error ? cause : new Error('Invalid native router response.')); }
    });
    this.child.stderr.on('data', (chunk: Buffer) => { this.stderr = (this.stderr + chunk.toString()).slice(-4000); });
    this.child.on('error', (error) => this.fail(error));
    this.child.on('exit', (code) => this.fail(new Error(`The native router stopped (${code ?? 'signal'}). ${this.stderr}`)));
    this.child.stdin.on('error', (error) => this.fail(error));
  }

  call<T>(op: PnsOperation, params?: unknown): Promise<T> {
    if (this.stopped) return Promise.reject(new Error('The native routing session has ended.'));
    if (this.pending.size >= 4) return Promise.reject(new Error('The native router is busy.'));
    const id = ++this.seq, input = JSON.stringify({ id, method: op, params });
    if (Buffer.byteLength(input) > MAX_MESSAGE) return Promise.reject(new Error('The board exceeds the native routing input limit.'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.fail(new Error('The native router did not answer in time.')), this.timeoutMs);
      this.pending.set(id, { resolve: (value) => resolve(value as T), reject, timer });
      this.child.stdin.write(input + '\n');
    });
  }

  close(): void { this.fail(new Error('The native routing session ended.')); }

  private fail(error: Error): void {
    if (this.stopped) return;
    this.stopped = true;
    for (const waiter of this.pending.values()) { clearTimeout(waiter.timer); waiter.reject(error); }
    this.pending.clear();
    this.child.kill();
  }
}
