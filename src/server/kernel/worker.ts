import { parentPort } from 'node:worker_threads';
import { localKernel, type KernelApi } from './Kernel';

/** Worker-thread entry: runs the kernel off the server's thread, one request at a time. */

interface Request {
  id: number;
  method: keyof KernelApi;
  args: unknown[];
}

/** Buffers to hand over instead of copying. */
function transferable(result: unknown): ArrayBuffer[] {
  const bytes = result instanceof Uint8Array ? result : (result as { mesh?: Uint8Array })?.mesh;
  return bytes ? [bytes.buffer as ArrayBuffer] : [];
}

parentPort!.on('message', async ({ id, method, args }: Request) => {
  try {
    const result = await (localKernel[method] as (...a: unknown[]) => Promise<unknown>)(...args);
    parentPort!.postMessage({ id, ok: true, result }, transferable(result));
  } catch (e) {
    parentPort!.postMessage({ id, ok: false, error: e instanceof Error ? e.message : 'The geometry kernel failed.' });
  }
});
