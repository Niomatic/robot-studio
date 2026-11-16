/** A disconnected window cannot keep private native processes alive; MCP sessions remain independent. */
export class PnsUiSessions {
  private sessions = new Set<string>();
  private closed = false;

  constructor(private cancel: (sessionId: string) => void) {}

  async run<T>(method: string, params: unknown, work: () => T | Promise<T>): Promise<T> {
    const begins = method === 'pcb.native.begin' || method === 'pcb.native.drag';
    if (this.closed && begins) throw new Error('The PCB window disconnected.');
    const id = (params as { sessionId?: unknown } | null)?.sessionId;
    const cancels = method === 'pcb.native.step' && (params as { operation?: unknown } | null)?.operation === 'cancel';
    let result: T;
    try { result = await work(); }
    finally { if (cancels && typeof id === 'string') this.sessions.delete(id); }
    if (begins) {
      const id = (result as { sessionId?: unknown } | null)?.sessionId;
      if (typeof id !== 'string') throw new Error('Native routing did not return a session identity.');
      if (this.closed) { this.stop(id); throw new Error('The PCB window disconnected before native routing began.'); }
      this.sessions.add(id);
    } else if (method === 'pcb.native.finish' && (result as { ok?: boolean } | null)?.ok === true) {
      if (typeof id === 'string') this.sessions.delete(id);
    }
    return result;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const id of this.sessions) this.stop(id);
    this.sessions.clear();
  }

  private stop(id: string): void {
    try { this.cancel(id); }
    catch { /* A stale or just-committed session has already closed its process. */ }
  }
}
