import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sketch } from '@core/sketch';
import { ArduinoCli } from '../firmware/ArduinoCli';
import { locateCli } from '../firmware/CliLocator';
import { runProcess } from '../firmware/process';
import { CompilationDatabase, mapCompilationDatabase } from './CompilationDatabase';

vi.mock('../firmware/CliLocator', () => ({ locateCli: vi.fn() }));
vi.mock('../firmware/process', () => ({ runProcess: vi.fn() }));
const directories: string[] = [];
const temporary = () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-studio-compilation-'));
  directories.push(dir);
  return dir;
};
const sketch = (): Sketch => ({ partId: 'U1', name: 'main', main: 'main.ino', fqbn: 'arduino:avr:nano', core: 'arduino:avr', files: [{ path: 'main.ino', content: '#include "motor.h"\nvoid setup() {}\nvoid loop() {}' }, { path: 'motor.h', content: '#pragma once\nstruct Motor { int angle; };' }] });
function command(root: string, build: string) {
  const source = join(build, 'sketch', 'main.ino.cpp');
  return [{ directory: root, file: source, arguments: ['C:/trusted toolchain/avr-g++.exe', '-mmcu=atmega328p', '-DF_CPU=16000000L', '-I', 'C:/trusted board headers', '-o', join(build, 'main.o'), '-c', source] }];
}

beforeEach(() => {
  vi.mocked(locateCli).mockReset().mockResolvedValue({ cli: new ArduinoCli('trusted-arduino-cli.exe'), version: '1.6.0', managed: true });
  vi.mocked(runProcess).mockReset().mockImplementation(async (_file, args) => {
    const build = args[args.indexOf('--build-path') + 1];
    const root = args.at(-1)!;
    writeFileSync(join(build, 'compile_commands.json'), JSON.stringify(command(root, build)));
    return { code: 0, stdout: '{}', stderr: '', timedOut: false };
  });
});
afterEach(() => {
  for (const dir of directories.splice(0)) {
    if (!dir.startsWith(join(tmpdir(), 'robot-studio-compilation-'))) throw new Error('Unexpected cleanup path');
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('controller compilation database', () => {
  it('maps the generated sketch command to .ino and retains actual board flags without running its compiler', async () => {
    const root = join(temporary(), 'project with spaces');
    mkdirSync(root);
    const context = await new CompilationDatabase(join(root, 'tools')).prepare(sketch(), root);
    expect(context.mode).toBe('board');
    const main = context.entries.find((entry) => entry.file.endsWith('main.ino'))!;
    expect(main.arguments).toContain('-DF_CPU=16000000L');
    expect(main.arguments).toContain('C:/trusted board headers');
    expect(main.arguments.slice(-5)).toEqual(['-x', 'c++', '-include', 'Arduino.h', join(root, 'main.ino')]);
    expect(main.arguments).not.toContain('-o');
    expect(main.arguments.some((arg) => arg.endsWith('main.ino.cpp'))).toBe(false);
    expect(runProcess).toHaveBeenCalledTimes(1);
    expect(vi.mocked(runProcess).mock.calls[0][0]).toBe('trusted-arduino-cli.exe');
    expect(vi.mocked(runProcess).mock.calls[0][1]).toContain('--only-compilation-database');
  });

  it('reuses flags for body edits, regenerates them for directives or target changes and isolates controllers', async () => {
    const root = temporary();
    const database = new CompilationDatabase(join(root, 'tools'));
    const source = sketch();
    await database.prepare(source, root);
    source.files[1].content += '\ninline int speed() { return 42; }';
    await database.prepare(source, root);
    expect(runProcess).toHaveBeenCalledTimes(1);
    expect(locateCli).toHaveBeenCalledTimes(1);
    source.files[0].content += '\n#include <Wire.h>';
    await database.prepare(source, root);
    expect(runProcess).toHaveBeenCalledTimes(2);
    source.fqbn = 'arduino:avr:uno';
    await database.prepare(source, root);
    expect(runProcess).toHaveBeenCalledTimes(3);
    await database.prepare(source, temporary());
    expect(runProcess).toHaveBeenCalledTimes(4);
  });

  it('labels missing or failed board context as generic and explains how to recover', async () => {
    const root = temporary();
    const database = new CompilationDatabase(root);
    vi.mocked(locateCli).mockResolvedValue(null);
    expect(await database.prepare(sketch(), root)).toMatchObject({ mode: 'generic', warning: expect.stringContaining('Install the toolchain') });
    vi.mocked(locateCli).mockResolvedValue({ cli: new ArduinoCli('trusted-arduino-cli.exe'), version: '1.6.0', managed: true });
    vi.mocked(runProcess).mockResolvedValue({ code: 1, stdout: '', stderr: 'Platform arduino:avr is not installed', timedOut: false });
    expect(await new CompilationDatabase(root).prepare(sketch(), root)).toMatchObject({ mode: 'generic', warning: expect.stringContaining('Platform arduino:avr is not installed') });
  });

  it('refreshes upgraded SDK include paths within a minute even while cached queries stay active', async () => {
    const root = temporary();
    const database = new CompilationDatabase(join(root, 'tools'));
    let sdk = 'C:/trusted board headers/version-one';
    vi.mocked(runProcess).mockImplementation(async (_file, args) => {
      const build = args[args.indexOf('--build-path') + 1];
      const commands = command(root, build);
      commands[0].arguments[commands[0].arguments.indexOf('C:/trusted board headers')] = sdk;
      writeFileSync(join(build, 'compile_commands.json'), JSON.stringify(commands));
      return { code: 0, stdout: '{}', stderr: '', timedOut: false };
    });
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    try {
      const first = await database.prepare(sketch(), root);
      expect(first.entries[0].arguments).toContain(sdk);
      sdk = 'C:/trusted board headers/version-two';
      for (const elapsed of [1000, 12000, 24000, 36000, 48000, 59000]) {
        clock.mockReturnValue(1_000_000 + elapsed);
        await database.prepare(sketch(), root);
      }
      expect(runProcess).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(1_060_001);
      const refreshed = await database.prepare(sketch(), root);
      expect(runProcess).toHaveBeenCalledTimes(2);
      expect(refreshed.entries[0].arguments).toContain(sdk);
      expect(refreshed.entries[0].arguments).not.toContain('C:/trusted board headers/version-one');
      await database.prepare(sketch(), root);
      expect(runProcess).toHaveBeenCalledTimes(2);
    } finally { clock.mockRestore(); }
  });

  it('rejects shell command strings and plugin flags instead of interpreting them', () => {
    const root = temporary();
    expect(() => mapCompilationDatabase([{ directory: root, file: 'main.ino.cpp', command: 'untrusted compiler --run' }], sketch(), root)).toThrow(/arguments arrays/);
    const commands = command(root, root);
    commands[0].arguments.splice(1, 0, '-Xclang', '-load', 'untrusted.dll');
    expect(() => mapCompilationDatabase(commands, sketch(), root)).toThrow(/Plugin-loading/);
  });

  it.skipIf(!process.env.ROBOT_STUDIO_LANGUAGE_REAL_ARDUINO)('records a real installed Arduino target when explicitly enabled', async () => {
    const { locateCli: actualLocate } = await vi.importActual<typeof import('../firmware/CliLocator')>('../firmware/CliLocator');
    const { runProcess: actualRun } = await vi.importActual<typeof import('../firmware/process')>('../firmware/process');
    vi.mocked(locateCli).mockImplementation(actualLocate);
    vi.mocked(runProcess).mockImplementation(actualRun);
    const root = join(temporary(), 'main');
    mkdirSync(root);
    const source = sketch();
    source.files = [{ path: 'main.ino', content: 'void setup() {}\nvoid loop() {}\n' }];
    writeFileSync(join(root, 'main.ino'), source.files[0].content);
    const context = await new CompilationDatabase(join(process.env.ROBOT_STUDIO_LANGUAGE_REAL_ARDUINO!, 'tools')).prepare(source, root);
    expect(context.mode, context.warning).toBe('board');
    expect(context.entries[0].arguments.some((arg) => arg.startsWith('-DARDUINO'))).toBe(true);
  }, 70_000);
});
