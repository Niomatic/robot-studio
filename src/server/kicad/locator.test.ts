import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { locateKicad } from './locator';
import { runKicad } from './process';

vi.mock('./process', () => ({ runKicad: vi.fn(), processFailure: () => 'Cannot start executable.' }));
const run = vi.mocked(runKicad);
const result = (stdout: string, code = 0) => ({ stdout, code, stderr: '', timedOut: false, cancelled: false });
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

describe('KiCad CLI locator', () => {
  it('uses only a trusted override and reports unsupported versions', async () => {
    vi.stubEnv('ROBOT_STUDIO_KICAD_CLI', 'C:\\trusted install\\kicad-cli.exe');
    run.mockResolvedValueOnce(result('8.0.9'));
    expect(await locateKicad()).toMatchObject({ available: true, supported: false, version: '8.0.9' });
    expect(run.mock.calls[0][0]).toBe('C:\\trusted install\\kicad-cli.exe');
  });

  it('reports a broken explicit override without silently selecting another binary', async () => {
    vi.stubEnv('ROBOT_STUDIO_KICAD_CLI', 'C:\\bad\\kicad-cli.exe');
    run.mockResolvedValueOnce(result('', 1));
    expect(await locateKicad()).toMatchObject({ available: false, supported: false });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('continues searching after finding an unsupported version', async () => {
    vi.stubEnv('ROBOT_STUDIO_KICAD_CLI', '');
    const tools = mkdtempSync(join(tmpdir(), 'kicad-locator-'));
    const bin = join(tools, 'kicad', 'bin');
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, process.platform === 'win32' ? 'kicad-cli.exe' : 'kicad-cli'), 'fixture');
    run.mockResolvedValueOnce(result('8.0.9')).mockResolvedValue(result('9.0.5'));
    expect(await locateKicad(tools)).toMatchObject({ available: true, supported: true, version: '9.0.5' });
    expect(run.mock.calls.length).toBeGreaterThan(1);
  });
});
