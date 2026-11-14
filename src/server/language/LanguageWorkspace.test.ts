import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef, Project } from '@core/types';
import { locateCli } from '../firmware/CliLocator';
import { ClangdClient } from './ClangdClient';
import { CompilationDatabase } from './CompilationDatabase';
import { LanguageWorkspace } from './LanguageWorkspace';

vi.mock('../firmware/CliLocator', () => ({ locateCli: vi.fn() }));
const directories: string[] = [];
const clients: ClangdClient[] = [];
const temporary = () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-studio-workspace-'));
  directories.push(dir);
  return dir;
};
const controller: ModuleDef = {
  id: 'test.controller', name: 'Test controller', category: 'controller', domain: 'electronic', specs: {}, geometry: { primitives: [] },
  programmable: { platform: 'arduino-avr', fqbn: 'arduino:avr:nano', logicVoltage: 5 },
  pins: [{ id: 'D3', name: 'D3', kind: 'io', gpio: '3' }],
};
const lookup = (id: string) => id === controller.id ? controller : undefined;
function project(): Project {
  const result = createProject('Robot with spaces');
  result.parts = ['U1', 'U2'].map((id) => ({ id, moduleId: controller.id, name: id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  result.nets = [{ id: 'N1', name: 'MOTOR_STEP', nodes: [{ partId: 'U1', pinId: 'D3' }, { partId: 'U2', pinId: 'D3' }] }];
  result.firmware = [
    { partId: 'U1', path: 'main.ino', content: '#include "lib/motor.h"\nvoid setup() {}\nvoid loop() {}' },
    { partId: 'U1', path: 'lib/motor.h', content: 'struct Motor { int angle; };' },
    { partId: 'U2', path: 'main.ino', content: 'void setup() {}\nvoid loop() {}' },
  ];
  return result;
}

beforeEach(() => vi.mocked(locateCli).mockReset().mockResolvedValue(null));
afterEach(async () => {
  for (const client of clients.splice(0)) client.dispose();
  for (const dir of directories.splice(0)) {
    if (!dir.startsWith(join(tmpdir(), 'robot-studio-workspace-'))) throw new Error('Unexpected cleanup path');
    await vi.waitFor(() => rmSync(dir, { recursive: true, force: true }), { timeout: 3000 });
  }
});

describe('stable controller language workspaces', () => {
  it('isolates project/controller sources and includes the pin map generated from the actual wiring', async () => {
    const data = join(temporary(), 'studio data with spaces');
    const workspace = new LanguageWorkspace(data);
    const first = project();
    const prepared = await workspace.prepare(first, lookup, 'U1');
    const second = await workspace.prepare(first, lookup, 'U2');
    expect(prepared.root).not.toBe(second.root);
    expect(prepared).toMatchObject({ partId: 'U1', fqbn: 'arduino:avr:nano', mode: 'generic', warning: expect.stringContaining('Generic C/C++ only') });
    expect(prepared.files.find((file) => file.path === 'pins.h')?.text).toContain('#define PIN_MOTOR_STEP 3');
    for (const file of prepared.files) {
      expect(fileURLToPath(file.uri)).toBe(file.file);
      expect(file.uri).toContain('%20');
      expect(readFileSync(file.file, 'utf8')).toBe(file.text);
    }
    const other = structuredClone(first);
    other.id += '-other';
    expect((await workspace.prepare(other, lookup, 'U1')).root).not.toBe(prepared.root);
  });

  it('writes only changed source files and removes only previously mirrored deleted headers', async () => {
    const data = temporary();
    const workspace = new LanguageWorkspace(data);
    const source = project();
    const prepared = await workspace.prepare(source, lookup, 'U1');
    const main = prepared.files.find((file) => file.path === 'main.ino')!;
    const header = prepared.files.find((file) => file.path === 'lib/motor.h')!;
    const old = new Date('2020-01-01T00:00:00Z');
    utimesSync(main.file, old, old);
    await workspace.prepare(source, lookup, 'U1');
    expect(statSync(main.file).mtimeMs).toBe(old.getTime());
    source.firmware.find((file) => file.partId === 'U1' && file.path === 'lib/motor.h')!.content = 'struct Motor { int speed; };';
    expect((await workspace.prepare(source, lookup, 'U1')).root).toBe(prepared.root);
    expect(readFileSync(header.file, 'utf8')).toContain('speed');
    const unrelated = join(prepared.root, 'notes.txt');
    writeFileSync(unrelated, 'leave this alone');
    source.firmware = source.firmware.filter((file) => file.path !== 'lib/motor.h');
    await new LanguageWorkspace(data).prepare(source, lookup, 'U1');
    expect(existsSync(header.file)).toBe(false);
    expect(readFileSync(unrelated, 'utf8')).toBe('leave this alone');
  });

  it.each(['../escape.h', 'lib/../../escape.h', '/escape.h', 'C:\\escape.h', 'C:escape.h', '\\\\server\\share\\escape.h', 'motor.h:stream', 'lib/NUL.h', 'lib/file.h.', 'compile_commands.json', '.clangd'])('rejects unsafe source path %s before writing', async (path) => {
    const data = temporary();
    const source = project();
    source.firmware.push({ partId: 'U1', path, content: 'unsafe' });
    await expect(new LanguageWorkspace(data).prepare(source, lookup, 'U1')).rejects.toThrow(/path|relative/i);
    expect(existsSync(join(data, 'language'))).toBe(false);
  });

  it('rejects Windows case collisions and symbolic-link destinations', async () => {
    const data = temporary();
    const source = project();
    source.firmware.push({ partId: 'U1', path: 'lib/MOTOR.H', content: 'collision' });
    const workspace = new LanguageWorkspace(data);
    await expect(workspace.prepare(source, lookup, 'U1')).rejects.toThrow(/collide/);
    source.firmware = source.firmware.filter((file) => !file.path.startsWith('lib/'));
    const prepared = await workspace.prepare(source, lookup, 'U1');
    const outside = temporary();
    symlinkSync(outside, join(prepared.root, 'lib'), process.platform === 'win32' ? 'junction' : 'dir');
    source.firmware.push({ partId: 'U1', path: 'lib/motor.h', content: 'escape' });
    await expect(workspace.prepare(source, lookup, 'U1')).rejects.toThrow(/Symbolic links/);
    expect(existsSync(join(outside, 'motor.h'))).toBe(false);
  });

  it('keeps the source URI stable when the controller target changes', async () => {
    const data = temporary();
    const workspace = new LanguageWorkspace(data);
    const source = project();
    const before = await workspace.prepare(source, lookup, 'U1');
    source.parts[0].build = { fqbn: 'arduino:avr:uno' };
    const after = await workspace.prepare(source, lookup, 'U1');
    expect(after.fqbn).toBe('arduino:avr:uno');
    expect(after.root).toBe(before.root);
    expect(after.files[0].uri).toBe(before.files[0].uri);
    expect(relative(realpathSync.native(data), after.root).startsWith('..')).toBe(false);
  });

  it('identifies compiler context changes independently from source body edits', async () => {
    const data = temporary();
    const workspace = new LanguageWorkspace(data);
    const source = project();
    let include = 'C:/trusted SDK/version-one';
    let directory = 'C:/trusted build directory';
    const database = vi.spyOn(CompilationDatabase.prototype, 'prepare').mockImplementation(async (_sketch, root) => ({
      mode: 'board', entries: [{ directory, file: join(root, 'main.ino'), arguments: ['clang++', '-I', include, join(root, 'main.ino')] }],
    }));
    try {
      const first = await workspace.prepare(source, lookup, 'U1');
      expect(first.contextIdentity).toMatch(/^[a-f0-9]{64}$/);
      source.firmware[0].content += '\nvoid helper() {}';
      expect((await workspace.prepare(source, lookup, 'U1')).contextIdentity).toBe(first.contextIdentity);
      include = 'C:/trusted SDK/version-two';
      const upgraded = await workspace.prepare(source, lookup, 'U1');
      expect(upgraded.contextIdentity).not.toBe(first.contextIdentity);
      directory = 'C:/new trusted build directory';
      const moved = await workspace.prepare(source, lookup, 'U1');
      expect(moved.contextIdentity).not.toBe(upgraded.contextIdentity);
      expect(moved.files[0].uri).toBe(first.files[0].uri);
    } finally { database.mockRestore(); }
  });

  const clangd = join(process.cwd(), '.tools', 'clangd_23.1.0', 'bin', process.platform === 'win32' ? 'clangd.exe' : 'clangd');
  it.skipIf(!existsSync(clangd))('uses the real clangd on a mirrored .ino file without claiming Arduino board support', async () => {
    const source = project();
    source.firmware.find((file) => file.partId === 'U1' && file.path === 'main.ino')!.content = '#include "lib/motor.h"\nvoid setup() {\n  Motor robot;\n  robot.angle = robotStep();\n}\nvoid loop() {}\n';
    source.firmware.find((file) => file.partId === 'U1' && file.path === 'lib/motor.h')!.content = 'struct Motor { int angle; };\ninline int robotStep() { return 3; }\n';
    const prepared = await new LanguageWorkspace(temporary()).prepare(source, lookup, 'U1');
    expect(prepared.mode).toBe('generic');
    const main = prepared.files.find((file) => file.path === 'main.ino')!;
    const header = prepared.files.find((file) => file.path === 'lib/motor.h')!;
    const client = new ClangdClient(clangd, prepared.root);
    clients.push(client);
    await client.start();
    await client.open(main.uri, main.text);
    const completion = await client.request<{ items: { label: string }[] }>('textDocument/completion', { textDocument: { uri: main.uri }, position: { line: 3, character: 8 } });
    expect(completion.items.some((item) => item.label.includes('angle'))).toBe(true);
    const definition = await client.request<{ uri: string }[]>('textDocument/definition', { textDocument: { uri: main.uri }, position: { line: 3, character: 19 } });
    expect(definition.some((item) => fileURLToPath(item.uri).toLowerCase() === header.file.toLowerCase()), JSON.stringify({ definition, expected: header.file })).toBe(true);
  }, 20_000);
});
