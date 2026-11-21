import { EventEmitter } from 'node:events';
import type { ApprovalRequest } from '@core/protocol';

const TIMEOUT_MS = 3 * 60_000;

interface Pending {
  request: ApprovalRequest;
  settle(allow: boolean): void;
}

/**
 * Agents may ask for things that touch the real world (flashing a board, downloading a
 * toolchain). Those wait here until the person at the window allows or denies them.
 * Emits "change" whenever the list of open requests changes.
 */
export class ApprovalBroker extends EventEmitter {
  private pending = new Map<number, Pending>();
  private rememberedKinds = new Set<ApprovalRequest['kind']>();
  private seq = 0;

  /** `someoneIsWatching` tells whether a window is open to show the question in. */
  constructor(private someoneIsWatching: () => boolean) {
    super();
  }

  get requests(): ApprovalRequest[] {
    return [...this.pending.values()].map((p) => p.request);
  }

  /** Resolves when the user allows it; rejects with a clear message otherwise. */
  require(kind: ApprovalRequest['kind'], title: string, detail: string): Promise<void> {
    if (this.rememberedKinds.has(kind)) return Promise.resolve();
    if (!this.someoneIsWatching()) {
      return Promise.reject(new Error(`"${title}" needs the user's approval, but the Robot Studio window is not open to ask in.`));
    }
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      const timer = setTimeout(() => this.answer(id, false), TIMEOUT_MS);
      this.pending.set(id, {
        request: { id, kind, title, detail },
        settle: (allow) => {
          clearTimeout(timer);
          if (allow) resolve();
          else reject(new Error(`The user did not approve "${title}".`));
        },
      });
      this.emit('change');
    });
  }

  /** `remember` allows the same kind of request for the rest of this run of the app. */
  answer(id: number, allow: boolean, remember = false): void {
    const p = this.pending.get(id);
    if (!p) return;
    this.pending.delete(id);
    // What reaches a printer is asked for every time: a yes for one print is not a yes for the next.
    // A print, and a program installed on this computer, are asked for every time.
    if (allow && remember && p.request.kind !== 'print' && p.request.kind !== 'addon' && p.request.kind !== 'python-package' && p.request.kind !== 'model-download') this.rememberedKinds.add(p.request.kind);
    p.settle(allow);
    this.emit('change');
  }
}
