import { fork } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { RuntimeState, TrialSpec } from '@core/ai/trial';
import type { AiFormat } from '@core/ai/types';
import type { InferenceRuntime, TrialProgress, TrialRun } from './InferenceRuntime';

/** A model that has not answered by then is stopped: a trial is a look, not a benchmark run overnight. */
const TIMEOUT_MS = 120_000;

/**
 * ONNX Runtime, from the pinned `runtimes/onnx` folder beside the app. It is native code, so every run is a process
 * of its own on that folder's run.mjs: a model that brings the runtime down takes that process with it, never the
 * studio. The only file that starts it.
 */
export class OnnxRuntime implements InferenceRuntime {
  readonly id = 'onnxruntime';
  readonly name = 'ONNX Runtime';
  readonly formats: AiFormat[] = ['onnx'];
  private readonly dir: string;

  constructor(runtimesDir: string) {
    this.dir = join(runtimesDir, 'onnx');
  }

  state(): RuntimeState {
    const base = { id: this.id, name: this.name, formats: this.formats, provider: 'the processor of this computer (CPU)' };
    const pkg = join(this.dir, 'node_modules', 'onnxruntime-node');
    if (!existsSync(join(this.dir, 'run.mjs')) || !existsSync(join(pkg, 'package.json'))) {
      return { ...base, installed: false, problem: 'ONNX Runtime is not installed beside the app. Run "npm install" in the project folder: it installs the runtimes/onnx folder too.' };
    }
    const bin = join(pkg, 'bin');
    if (!existsSync(bin) || !readdirSync(bin).some((napi) => existsSync(join(bin, napi, process.platform, process.arch)))) {
      return { ...base, installed: false, problem: `The ONNX Runtime beside the app has no build for this computer (${process.platform} ${process.arch}). Run "npm install" in the project folder on this computer.` };
    }
    return { ...base, installed: true, version: String((JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')) as { version?: string }).version ?? '') };
  }

  run(file: string, spec: TrialSpec, opts: { signal?: AbortSignal; onProgress?: (progress: TrialProgress) => void } = {}): Promise<TrialRun> {
    const state = this.state();
    if (!state.installed) return Promise.reject(new Error(state.problem));
    return new Promise<TrialRun>((resolve, reject) => {
      // Electron's own program runs the file as Node does when told so; plain Node ignores the variable.
      const child = fork(join(this.dir, 'run.mjs'), [], { execPath: process.execPath, execArgv: [], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], windowsHide: true });
      let settled = false;
      let said = '';
      const finish = (end: () => void): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        opts.signal?.removeEventListener('abort', stop);
        if (child.exitCode === null) child.kill();
        end();
      };
      const stop = (): void => finish(() => reject(Object.assign(new Error('Running the model was stopped.'), { name: 'AbortError' })));
      const timer = setTimeout(() => finish(() => reject(new Error(`The model had not answered after ${TIMEOUT_MS / 1000} s and was stopped.`))), TIMEOUT_MS);
      opts.signal?.addEventListener('abort', stop, { once: true });
      child.stderr?.on('data', (chunk) => { said = (said + String(chunk)).slice(-1200); });
      child.on('message', (message: { type: string; result?: TrialRun; message?: string } & TrialProgress) => {
        if (message.type === 'progress') opts.onProgress?.({ phase: message.phase, done: message.done, of: message.of });
        else if (message.type === 'result' && message.result) finish(() => resolve(message.result!));
        else finish(() => reject(new Error(message.message ?? 'ONNX Runtime gave no answer.')));
      });
      child.on('error', (error) => finish(() => reject(new Error(`ONNX Runtime could not be started: ${error.message}`))));
      child.on('exit', (code, signal) => {
        const last = said.trim().split('\n').pop()?.trim();
        finish(() => reject(new Error(`ONNX Runtime stopped while it ran the model (${signal ?? `exit code ${code}`}): the model brought it down.${last ? ` It said: ${last}` : ''}`)));
      });
      if (opts.signal?.aborted) stop();
      else child.send({ file, spec });
    });
  }
}
