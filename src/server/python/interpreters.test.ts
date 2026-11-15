import { describe, expect, it } from 'vitest';
import { findInterpreters, parsePyLauncher } from './interpreters';

describe('the Python interpreters of this computer', () => {
  it('reads what the py launcher lists, and which one it picks', () => {
    const text = [
      ' -V:3.12 *        C:\\Python312\\python.exe',
      ' -V:3.11          C:\\Python311\\python.exe',
      ' -V:ContinuumAnalytics/Anaconda39-64 D:\\Anaconda3\\python.exe',
      'Installed Pythons found by py Launcher for Windows',
    ].join('\r\n');
    expect(parsePyLauncher(text)).toEqual([
      { path: 'C:\\Python312\\python.exe', launcherDefault: true },
      { path: 'C:\\Python311\\python.exe', launcherDefault: false },
      { path: 'D:\\Anaconda3\\python.exe', launcherDefault: false },
    ]);
  });

  it('offers only interpreters that answer with their version', async () => {
    const found = await findInterpreters();
    for (const i of found) {
      expect(i.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(i.path).not.toMatch(/WindowsApps/i);
    }
  }, 60_000);
});
