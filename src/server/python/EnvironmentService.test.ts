import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { runProcess, type RunResult } from '../firmware/process';
import { Jobs } from '../jobs/Jobs';
import { EnvironmentService } from './EnvironmentService';
import { findInterpreters, type Interpreter } from './interpreters';

vi.mock('../firmware/process', { spy: true });

const folders: string[] = [];
const successful: RunResult = { code: 0, stdout: '', stderr: '', timedOut: false };
const base = (await findInterpreters())[0];
const hasVenv = base && (await runProcess(base.path, ['-I', '-c', 'import ensurepip, venv'], { timeoutMs: 8000 })).code === 0;
const processMock = vi.mocked(runProcess);

function service() {
  const dir = mkdtempSync(join(tmpdir(), 'robot-environments-'));
  folders.push(dir);
  const jobs = new Jobs();
  return { dir, jobs, environments: new EnvironmentService(dir, jobs) };
}

function standIn(dir: string): Interpreter {
  const path = join(dir, process.platform === 'win32' ? 'python.exe' : 'python');
  writeFileSync(path, 'an interpreter already probed by the caller');
  return { path, version: '3.12.5', source: 'added' };
}

function mockVenv(): void {
  processMock.mockImplementationOnce(async (_file, args) => {
    const target = args[3];
    writeFileSync(join(target, 'pyvenv.cfg'), 'include-system-site-packages = false');
    const python = join(target, ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
    mkdirSync(dirname(python));
    writeFileSync(python, 'managed test interpreter');
    return successful;
  });
}

afterEach(() => processMock.mockReset());
afterAll(() => { for (const dir of folders) rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); });

describe('shared Python environments', () => {
  it('registers, renames and reports availability of machine-local interpreters across restarts', () => {
    const { dir, environments } = service();
    const interpreter = standIn(dir);
    const changed = vi.fn();
    environments.on('changed', changed);
    const added = environments.register('  Robotics  ', interpreter);
    expect(added).toMatchObject({ name: 'Robotics', kind: 'existing', interpreter: interpreter.path, available: true });
    expect(changed).toHaveBeenLastCalledWith({ environments: [added] });
    expect(() => environments.register('Another name', interpreter)).toThrow(/already registered/);
    expect(() => environments.prepareInstall(added.id, 'numpy')).toThrow(/created by Robot Studio/);
    const renamed = environments.rename(added.id, 'Vision');
    const reopened = new EnvironmentService(dir, new Jobs());
    expect(reopened.get(added.id)).toEqual(renamed);
    reopened.remove(added.id);
    expect(existsSync(interpreter.path)).toBe(true);
    expect(new EnvironmentService(dir, new Jobs()).list()).toEqual({ environments: [] });
    rmSync(interpreter.path);
    expect(environments.get(added.id)).toMatchObject({ available: false });
  });

  it.skipIf(!hasVenv)('creates a dedicated environment with its bundled pip while offline', async () => {
    const { dir, environments, jobs } = service();
    const pending = environments.create('Local robotics', base);
    expect(jobs.list).toHaveLength(1);
    await expect(environments.create('local robotics', base)).rejects.toThrow(/already exists or is being created/);
    const created = await pending;
    expect(created).toMatchObject({ kind: 'managed', available: true, version: base.version });
    expect(created.interpreter).toContain(join(dir, 'environments', created.id));
    const real = await vi.importActual<typeof import('../firmware/process')>('../firmware/process');
    const prepared = environments.prepareInstall(created.id, 'pip');
    processMock.mockImplementationOnce((python, args, options) => real.runProcess(python, [...args.slice(0, 5), '--version'], options));
    expect((await environments.install(prepared)).output).toContain(join(dir, 'environments', created.id));
    processMock.mockImplementationOnce((python, args, options) => real.runProcess(python, [...args.slice(0, 3), dir, '--version'], options));
    await expect(environments.install(prepared)).rejects.toThrow(/did not start in the selected environment/);
    expect(jobs.list).toEqual([]);
    environments.remove(created.id);
    expect(environments.get(created.id)).toBeUndefined();
    expect(existsSync(created.interpreter)).toBe(true);
  }, 60_000);

  it('installs validated PyPI packages only through their approved managed interpreter', async () => {
    const { dir, environments } = service();
    mockVenv();
    const created = await environments.create('Motion', standIn(dir));
    for (const input of ['--user', '../file.whl', 'https://host/file.whl', 'numpy --user', 'foo[extra]', 'pkg>=1', 'sample-1.0-py3-none-any.whl', 'sample-1.0.tar.gz']) {
      expect(() => environments.prepareInstall(created.id, input)).toThrow(/package name/);
    }
    const stale = environments.prepareInstall(created.id, 'numpy');
    const renamed = environments.rename(created.id, 'Controls');
    await expect(environments.install(stale)).rejects.toThrow(/environment changed/);
    const prepared = environments.prepareInstall(created.id, ' numpy==2.1.3 ');
    let complete!: (result: RunResult) => void;
    processMock.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    const pending = environments.install(prepared);
    expect(processMock).toHaveBeenLastCalledWith(renamed.interpreter, [
      '-I', '-c', expect.stringContaining('PIP_CONFIG_FILE'), expect.stringContaining(created.id), '--isolated', '--require-virtualenv', 'install',
      '--disable-pip-version-check', '--no-input', '--only-binary=:all:', '--index-url', 'https://pypi.org/simple', '--', 'numpy==2.1.3',
    ], expect.anything());
    await expect(environments.install(prepared)).rejects.toThrow(/being installed/);
    expect(() => environments.remove(created.id)).toThrow(/being installed/);
    complete({ ...successful, stdout: 'Installed numpy' });
    await expect(pending).resolves.toEqual({ environment: renamed, packageSpec: 'numpy==2.1.3', output: 'Installed numpy' });
    environments.remove(created.id);
    await expect(environments.install(prepared)).rejects.toThrow(/not registered/);
  });

  it('rejects registering another executable of the same managed environment', async () => {
    const { dir, environments } = service();
    const base = standIn(dir);
    mockVenv();
    const created = await environments.create('Robotics', base);
    const alias = join(dirname(created.interpreter), process.platform === 'win32' ? 'python3.exe' : 'python3');
    writeFileSync(alias, 'alternate executable of the same virtual environment');
    expect(() => environments.register('Alias', { ...base, path: alias })).toThrow(/already registered/);
  });

  it('rejects linked aliases and refuses a managed folder redirected to another location', async (context) => {
    const { dir, environments } = service();
    const base = standIn(dir);
    mockVenv();
    const created = await environments.create('Robotics', base);
    const bin = dirname(created.interpreter);
    const alias = join(dir, 'alias');
    try {
      symlinkSync(bin, alias, 'junction');
    } catch (error) {
      if (['EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) context.skip();
      throw error;
    }
    expect(() => environments.register('Alias', { ...base, path: join(alias, basename(created.interpreter)) })).toThrow(/already registered/);

    const prepared = environments.prepareInstall(created.id, 'numpy');
    const destination = dirname(bin);
    const moved = join(dir, 'Moved');
    renameSync(destination, moved);
    symlinkSync(moved, destination, 'junction');
    expect(environments.get(created.id)).toMatchObject({ available: false });
    await expect(environments.install(prepared)).rejects.toThrow(/missing/);
  });

  it('preserves a corrupt registry that binds one ID to multiple interpreters', () => {
    const { dir, environments } = service();
    const interpreter = standIn(dir);
    const added = environments.register('Robotics', interpreter);
    const registry = join(dir, 'python-environments.json');
    const corrupt = JSON.stringify({ format: 1, environments: [added, { ...added, name: 'Other', interpreter: join(dir, 'other-python') }] });
    writeFileSync(registry, corrupt);

    const reopened = new EnvironmentService(dir, new Jobs());
    expect(reopened.list()).toEqual({ environments: [] });
    expect(() => reopened.register('Replacement', interpreter)).toThrow(/registry could not be read/);
    expect(readFileSync(registry, 'utf8')).toBe(corrupt);
  });

  it('cleans up a failed creation and leaves no registered environment', async () => {
    const { dir, environments } = service();
    processMock.mockResolvedValueOnce({ ...successful, code: 1, stderr: 'The base Python has no venv module.' });
    await expect(environments.create('Broken', standIn(dir))).rejects.toThrow(/no venv module/);
    expect(environments.list()).toEqual({ environments: [] });
    expect(readdirSync(join(dir, 'environments'))).toEqual([]);
  });
});
