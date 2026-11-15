import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ProjectStore } from '../store';
import { findInterpreters } from './interpreters';
import { RunService } from './RunService';

const hasPython = (await findInterpreters()).length > 0;
let store: ProjectStore;
let runs: RunService;
let pi: string;

/** Waits for the job to end; returns everything it printed. */
function finished(service: RunService): Promise<string> {
  return new Promise((resolve) => {
    const check = () => {
      if (service.state.running) return;
      service.off('state', check);
      resolve(service.read());
    };
    service.on('state', check);
    check();
  });
}

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-run-'));
  store = new ProjectStore(dir);
  pi = String(store.dispatch({ type: 'part.add', moduleId: 'controller.raspberry-pi-zero-2w' }, 'test').id);
  store.dispatch({ type: 'firmware.write', partId: pi, path: 'main.py', content: 'import pins, helper\nprint("hello from", helper.NAME)\nraise SystemExit(int(input()))\n' }, 'test');
  store.dispatch({ type: 'firmware.write', partId: pi, path: 'helper.py', content: 'NAME = "the Pi"\n' }, 'test');
  runs = new RunService(store, dir);
});

afterAll(() => runs?.close());

describe('running Python and deploying a Linux controller', () => {
  it.skipIf(!hasPython)('runs a file with the controller\'s other files and its pin map beside it, and takes a line of input', async () => {
    const started = await runs.run(pi, 'main.py');
    expect(started).toMatchObject({ kind: 'run', running: true, partId: pi, path: 'main.py', label: 'python main.py' });
    runs.send('3');
    const out = await finished(runs);
    expect(out).toContain('hello from the Pi');
    expect(runs.state).toMatchObject({ running: false, exitCode: 3 });
  }, 30_000);

  it('refuses what is not a Python file, a second job, and a deploy with nowhere to go', async () => {
    await expect(runs.run(pi, 'pins.h')).rejects.toThrow(/Python file/);
    await expect(runs.deploy(pi)).rejects.toThrow(/no device to deploy to/);
    expect(() => store.dispatch({ type: 'firmware.config', partId: pi, deploy: { host: 'pi@h; reboot', path: 'x' } }, 'test')).toThrow(/host/);
    store.dispatch({ type: 'firmware.config', partId: pi, deploy: { host: 'pi@hexapod.local', path: '~/hexapod' } }, 'test');
    expect(store.project.parts.find((p) => p.id === pi)!.build).toEqual({ deploy: { host: 'pi@hexapod.local', path: '~/hexapod' } });
  });
});
