import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runProcess } from '../firmware/process';
import { locateClangd } from './ClangdLocator';

vi.mock('../firmware/process', () => ({ runProcess: vi.fn() }));
const directories: string[] = [];
const temporary = () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-studio-locator-'));
  directories.push(dir);
  return dir;
};
const executable = process.platform === 'win32' ? 'clangd.exe' : 'clangd';
const fakeFile = (file: string) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, 'test placeholder'); return file; };

beforeEach(() => {
  vi.stubEnv('PATH', '');
  vi.stubEnv('ROBOT_STUDIO_CLANGD', '');
  vi.mocked(runProcess).mockReset().mockResolvedValue({ code: 0, stdout: 'clangd version 23.1.0\n', stderr: '', timedOut: false });
});
afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of directories.splice(0)) {
    if (!dir.startsWith(join(tmpdir(), 'robot-studio-locator-'))) throw new Error('Unexpected cleanup path');
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('clangd executable location', () => {
  it('uses the explicit host override before managed tools and keeps paths with spaces intact', async () => {
    const tools = temporary();
    const override = fakeFile(join(tools, 'chosen tool', executable));
    fakeFile(join(tools, 'clangd', 'bin', executable));
    vi.stubEnv('ROBOT_STUDIO_CLANGD', override);
    expect(await locateClangd(tools)).toEqual({ available: true, path: override, version: '23.1.0' });
    expect(runProcess).toHaveBeenCalledExactlyOnceWith(override, ['--version'], { timeoutMs: 10_000 });
  });

  it('finds a managed installation and an explicit PATH entry', async () => {
    const tools = temporary();
    const managed = fakeFile(join(tools, 'clangd', 'bin', executable));
    expect((await locateClangd(tools)).path).toBe(managed);
    const pathDirectory = temporary();
    const onPath = fakeFile(join(pathDirectory, executable));
    vi.stubEnv('PATH', pathDirectory);
    expect((await locateClangd()).path).toBe(onPath);
  });

  it('reports a timed-out or unusable executable instead of claiming availability', async () => {
    const override = fakeFile(join(temporary(), executable));
    vi.stubEnv('ROBOT_STUDIO_CLANGD', override);
    vi.mocked(runProcess).mockResolvedValue({ code: null, stdout: '', stderr: '', timedOut: true });
    expect(await locateClangd()).toMatchObject({ available: false, error: expect.stringContaining('timed out') });
    vi.mocked(runProcess).mockResolvedValue({ code: 0, stdout: 'a different executable', stderr: '', timedOut: false });
    expect(await locateClangd()).toMatchObject({ available: false, error: expect.stringContaining('did not return a clangd version') });
  });
});
