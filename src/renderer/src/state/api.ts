import { DEFAULT_PORT, UI_SOCKET_PATH, type ServerPush } from '@core/protocol';
import { parseView, viewKey, type WindowView } from '@core/windows';

type PushListener = (msg: Exclude<ServerPush, { type: 'reply' }>) => void;
type StatusListener = (connected: boolean) => void;

/**
 * WebSocket client of the studio server. This is the UI's only link to the project:
 * it works the same inside the Electron window and in a plain browser tab.
 */
class StudioClient {
  readonly port: number;
  /** What this window shows when it is a window of its own (brief 115): its address says so. Null in the main window. */
  readonly view: WindowView | null;
  private ws: WebSocket | null = null;
  private seq = 0;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private pushListeners = new Set<PushListener>();
  private statusListeners = new Set<StatusListener>();
  private retry = 0;

  constructor() {
    const query = new URLSearchParams(window.location.search);
    this.port = Number(query.get('port')) || DEFAULT_PORT;
    this.view = parseView(query.get('view'));
    this.connect();
  }

  private connect(): void {
    // The server learns from the address what this window shows.
    const ws = new WebSocket(`ws://127.0.0.1:${this.port}${UI_SOCKET_PATH}${this.view ? `?view=${encodeURIComponent(viewKey(this.view))}` : ''}`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.statusListeners.forEach((fn) => fn(true));
    };
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data)) as ServerPush;
      if (msg.type === 'reply') {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(new Error(msg.error));
      } else {
        this.pushListeners.forEach((fn) => fn(msg));
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      for (const p of this.pending.values()) p.reject(new Error('Connection to Robot Studio was lost.'));
      this.pending.clear();
      this.statusListeners.forEach((fn) => fn(false));
      // The server restarts on every main-process code change in dev: reconnect quickly.
      this.retry = Math.min(this.retry + 1, 6);
      window.setTimeout(() => this.connect(), 250 * this.retry);
    };
    ws.onerror = () => ws.close();
  }

  call<T = unknown>(method: string, params?: unknown): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('Not connected to Robot Studio.'));
        return;
      }
      const id = ++this.seq;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  onPush(fn: PushListener): () => void {
    this.pushListeners.add(fn);
    return () => this.pushListeners.delete(fn);
  }

  /** True while the socket to the server is open. */
  get isOpen(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** Reports the connection now, and every time it changes. */
  onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.isOpen);
    return () => this.statusListeners.delete(fn);
  }
}

export const client = new StudioClient();
