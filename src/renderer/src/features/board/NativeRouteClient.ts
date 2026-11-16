import type { NativeRouteOperation, NativeRouteReply } from '@core/pcbNativeRouting';

type Rpc = <T>(method: string, params?: unknown) => Promise<T>;

/** One native cursor request in flight; pointer motion replaces the waiting position. */
export class NativeRouteClient {
  private sessionId: string | null = null;
  private closed = false;
  private controlling = false;
  private pendingMove: unknown;
  private moving: Promise<void> | null = null;

  constructor(private rpc: Rpc, private publish: (reply: NativeRouteReply) => void, private failed: (error: Error) => void) {}

  async begin(params: unknown): Promise<NativeRouteReply> {
    return this.start('pcb.native.begin', params);
  }

  async beginDrag(params: unknown): Promise<NativeRouteReply> {
    return this.start('pcb.native.drag', params);
  }

  private async start(method: string, params: unknown): Promise<NativeRouteReply> {
    const reply = await this.rpc<NativeRouteReply>(method, params);
    if (this.closed) { void this.rpc('pcb.native.step', { sessionId: reply.sessionId, operation: 'cancel', params: {} }).catch(() => {}); throw new Error('The route was cancelled.'); }
    this.sessionId = reply.sessionId; this.publish(reply);
    return reply;
  }

  move(params: unknown): void {
    if (this.closed || !this.sessionId) return;
    this.pendingMove = params;
    this.pump();
  }

  async control(operation: NativeRouteOperation, params: unknown = {}): Promise<NativeRouteReply> {
    return this.controlled(() => this.rpc('pcb.native.step', { sessionId: this.sessionId, operation, params }));
  }

  async finish(position?: unknown): Promise<NativeRouteReply> {
    return this.controlled(async () => {
      try {
        if (position !== undefined) await this.rpc('pcb.native.step', { sessionId: this.sessionId, operation: 'move', params: position });
        const reply = await this.rpc<NativeRouteReply>('pcb.native.finish', { sessionId: this.sessionId });
        return reply;
      } finally { this.pendingMove = undefined; }
    }, true);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true; this.pendingMove = undefined;
    if (this.sessionId) void this.rpc('pcb.native.step', { sessionId: this.sessionId, operation: 'cancel', params: {} }).catch(() => {});
  }

  private async controlled(run: () => Promise<NativeRouteReply>, terminal = false): Promise<NativeRouteReply> {
    if (this.closed || !this.sessionId) throw new Error('The native route has ended.');
    if (this.controlling) throw new Error('The route is busy.');
    this.controlling = true; this.pendingMove = undefined;
    try {
      await this.moving;
      if (this.closed) throw new Error('The native route has ended.');
      const reply = await run();
      if (!this.closed) this.publish(reply);
      if (terminal && reply.ok) this.closed = true;
      return reply;
    } finally { this.controlling = false; this.pump(); }
  }

  private pump(): void {
    if (this.closed || this.controlling || this.moving || this.pendingMove === undefined) return;
    const params = this.pendingMove; this.pendingMove = undefined;
    this.moving = this.rpc<NativeRouteReply>('pcb.native.step', { sessionId: this.sessionId, operation: 'move', params }).then((reply) => {
      if (!this.closed && this.pendingMove === undefined && !this.controlling) this.publish(reply);
    }).catch((cause) => { if (!this.closed) this.failed(cause instanceof Error ? cause : new Error(String(cause))); })
      .finally(() => { this.moving = null; this.pump(); });
  }
}
