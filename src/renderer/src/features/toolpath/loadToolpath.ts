import type { Toolpath, ToolpathSource } from '@core/gcode';
import { client } from '@/state/api';
import ToolpathWorker from './toolpath.worker?worker';

export interface LoadedToolpath {
  tp: Toolpath;
  bytes: Uint8Array;
}

/** The last two programs read: opening one again is at once, and an old one is let go. */
const kept = new Map<string, Promise<LoadedToolpath>>();

/** A G-code file read and interpreted in a worker, by the token the server registered it under. */
export function loadToolpath(source: ToolpathSource): Promise<LoadedToolpath> {
  const known = kept.get(source.token);
  if (known) return known;
  const loading = new Promise<LoadedToolpath>((done, fail) => {
    const worker = new ToolpathWorker();
    worker.onmessage = (e: MessageEvent<{ ok: true; tp: Toolpath; bytes: Uint8Array } | { ok: false; error: string }>) => {
      worker.terminate();
      if (e.data.ok) done({ tp: e.data.tp, bytes: e.data.bytes });
      else fail(new Error(e.data.error));
    };
    worker.onerror = (e) => {
      worker.terminate();
      fail(new Error(e.message || 'The G-code could not be read.'));
    };
    worker.postMessage({ url: `http://127.0.0.1:${client.port}/gcode/${source.token}` });
  });
  kept.set(source.token, loading);
  loading.catch(() => kept.delete(source.token));
  while (kept.size > 2) kept.delete(kept.keys().next().value!);
  return loading;
}
