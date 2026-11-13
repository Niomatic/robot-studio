import { parentPort } from 'node:worker_threads';

interface Request {
  id: number;
  method: string;
  args: unknown[];
}

/**
 * The worker-thread side of WorkerHost: answers each request by calling the method of
 * that name on `api`. `transfer` names the buffers of a result to hand over instead of
 * copying; `failed` is the message when an engine throws something that is not an Error.
 */
export function serve(api: object, failed: string, transfer: (result: unknown) => ArrayBuffer[] = () => []): void {
  parentPort!.on('message', async ({ id, method, args }: Request) => {
    try {
      const result = await (api as Record<string, (...a: unknown[]) => Promise<unknown>>)[method](...args);
      parentPort!.postMessage({ id, ok: true, result }, transfer(result));
    } catch (e) {
      parentPort!.postMessage({ id, ok: false, error: e instanceof Error ? e.message : failed });
    }
  });
}
