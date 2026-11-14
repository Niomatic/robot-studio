import { spawn } from 'node:child_process';

export interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  cancelled: boolean;
  error?: string;
}

export interface ProcessOptions {
  timeoutMs: number;
  signal?: AbortSignal;
  cwd?: string;
}

/** KiCad runs directly, with bounded output and no shell interpreting project names. */
export function runKicad(file: string, args: string[], options: ProcessOptions): Promise<ProcessResult> {
  return new Promise((resolve) => {
    const result: ProcessResult = { code: null, stdout: '', stderr: '', timedOut: false, cancelled: false };
    if (options.signal?.aborted) return resolve({ ...result, cancelled: true });
    const child = spawn(file, args, { cwd: options.cwd, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    const cancel = () => { result.cancelled = true; child.kill(); };
    const timer = setTimeout(() => { result.timedOut = true; child.kill(); }, options.timeoutMs);
    options.signal?.addEventListener('abort', cancel, { once: true });
    let bytes = 0;
    const collect = (stream: 'stdout' | 'stderr', data: Buffer) => {
      bytes += data.byteLength;
      if (bytes > 8 * 1024 * 1024) {
        result.error = 'KiCad produced more than 8 MiB of output; the process was stopped.';
        child.kill();
      } else result[stream] += data.toString('utf8');
    };
    child.stdout.on('data', (data: Buffer) => collect('stdout', data));
    child.stderr.on('data', (data: Buffer) => collect('stderr', data));
    child.on('error', (error) => { result.error = error.message; });
    child.on('close', (code) => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', cancel);
      resolve({ ...result, code });
    });
  });
}

export function processFailure(result: ProcessResult): string {
  if (result.cancelled) return 'KiCad operation was cancelled.';
  if (result.timedOut) return 'KiCad exceeded its time limit; the process was stopped.';
  return result.error ?? (result.stderr.trim() || result.stdout.trim() || `KiCad exited with code ${result.code}.`);
}
