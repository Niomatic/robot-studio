import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PYTHON_ENVIRONMENT_SETTING, type PythonEnvironment } from '@core/pythonEnvironment';
import { runProcess } from '../firmware/process';
import { ProjectStore } from '../store';
import { findInterpreters } from './interpreters';
import { RunService } from './RunService';

const [systemPython] = await findInterpreters();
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
  it.skipIf(!systemPython)('runs a file with the controller\'s other files and its pin map beside it, and takes a line of input', async () => {
    const started = await runs.run(pi, 'main.py');
    expect(started).toMatchObject({ kind: 'run', running: true, partId: pi, path: 'main.py', label: 'python main.py' });
    runs.send('3');
    const out = await finished(runs);
    expect(out).toContain('hello from the Pi');
    expect(runs.state).toMatchObject({ running: false, exitCode: 3 });
  }, 30_000);

  it.skipIf(!systemPython)('runs two projects with the same environment modules and makes its Python available to subprocesses', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'robot-shared-run-'));
    const root = join(dir, 'Shared Python');
    const python = join(root, ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
    const projectStore = new ProjectStore(dir);
    const environment: PythonEnvironment = { id: '4534945d-d73a-449d-90b5-0a7593e525ac', name: 'Shared Python', kind: 'managed', interpreter: python, available: true, version: systemPython!.version };
    const namedRuns = new RunService(projectStore, dir, undefined, { get: (id) => id === environment.id ? environment : undefined });
    try {
      const make = await runProcess(systemPython!.path, ['-m', 'venv', '--without-pip', root], { timeoutMs: 20_000 });
      expect(make.code, make.stderr).toBe(0);
      const seed = await runProcess(python, ['-c', 'from pathlib import Path; import site; (Path(site.getsitepackages()[0]) / "rs_shared_marker.py").write_text("MARKER = 8726\\n")'], { timeoutMs: 8000 });
      expect(seed.code).toBe(0);
      vi.stubEnv('PYTHONHOME', join(dir, 'unrelated-python'));
      vi.stubEnv('PYTHONPATH', dir);
      const source = [
        'import os, pathlib, shutil, subprocess, sys, rs_shared_marker',
        'assert pathlib.Path(sys.prefix).resolve() == pathlib.Path(os.environ["VIRTUAL_ENV"]).resolve()',
        'assert not os.environ.get("PYTHONHOME") and not os.environ.get("PYTHONPATH")',
        // Windows CreateProcess searches the base python.exe directory before PATH. Resolve the child through PATH first.
        'python = shutil.which("python")',
        'print(rs_shared_marker.MARKER, subprocess.check_output([python, "-c", "import rs_shared_marker; print(rs_shared_marker.MARKER)"], text=True).strip())',
      ].join('\n');
      for (const name of ['One robot', 'Other robot']) {
        projectStore.newProject(name, 'test');
        const partId = String(projectStore.dispatch({ type: 'part.add', moduleId: 'controller.raspberry-pi-zero-2w' }, 'test').id);
        projectStore.dispatch({ type: 'firmware.write', partId, path: 'main.py', content: source }, 'test');
        projectStore.dispatch({ type: 'settings.project', values: { [PYTHON_ENVIRONMENT_SETTING]: environment.id } }, 'test');
        await namedRuns.run(partId, 'main.py');
        const output = await finished(namedRuns);
        expect(output).toContain('Shared Python');
        expect(output).toContain('8726 8726');
        expect(namedRuns.state.exitCode).toBe(0);
      }
    } finally {
      vi.unstubAllEnvs();
      namedRuns.close();
      projectStore.flush();
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  }, 45_000);

  it('stops before execution when the selected environment is missing or the approved runtime changes', async () => {
    const id = '8dabf4f7-2283-4215-884f-d47b3234254c';
    const environment: PythonEnvironment = { id, name: 'Named Python', kind: 'existing', interpreter: process.execPath, available: true, version: '3.12.0' };
    const namedRuns = new RunService(store, tmpdir(), undefined, { get: (ref) => ref === environment.id ? environment : undefined });
    store.dispatch({ type: 'settings.project', values: { [PYTHON_ENVIRONMENT_SETTING]: id } }, 'test');
    try {
      const prepared = await namedRuns.prepareRun(pi, 'main.py');
      environment.version = '3.13.0';
      await expect(namedRuns.run(pi, 'main.py', prepared)).rejects.toThrow(/environment changed/);
      environment.available = false;
      await expect(namedRuns.run(pi, 'main.py')).rejects.toThrow(/Named Python.+unavailable/);
      store.dispatch({ type: 'settings.project', values: { [PYTHON_ENVIRONMENT_SETTING]: '8dabf4f7-2283-4215-884f-d47b3234254d' } }, 'test');
      await expect(namedRuns.run(pi, 'main.py')).rejects.toThrow(/missing on this computer/);
      expect(namedRuns.state.kind).toBeNull();
    } finally {
      store.dispatch({ type: 'settings.project', values: { [PYTHON_ENVIRONMENT_SETTING]: null } }, 'test');
    }
  });

  it('refuses what is not a Python file, a second job, and a deploy with nowhere to go', async () => {
    await expect(runs.run(pi, 'pins.h')).rejects.toThrow(/Python file/);
    await expect(runs.deploy(pi)).rejects.toThrow(/no device to deploy to/);
    expect(() => store.dispatch({ type: 'firmware.config', partId: pi, deploy: { host: 'pi@h; reboot', path: 'x' } }, 'test')).toThrow(/host/);
    store.dispatch({ type: 'firmware.config', partId: pi, deploy: { host: 'pi@hexapod.local', path: '~/hexapod' } }, 'test');
    expect(store.project.parts.find((p) => p.id === pi)!.build).toEqual({ deploy: { host: 'pi@hexapod.local', path: '~/hexapod' } });
  });
});
