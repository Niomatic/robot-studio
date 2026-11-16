import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { locatePns } from './locator';

const directories: string[] = [];
const platform = Object.getOwnPropertyDescriptor(process, 'platform')!, architecture = Object.getOwnPropertyDescriptor(process, 'arch')!;
const temporary = () => { const directory = mkdtempSync(join(tmpdir(), 'robot-pns-locator-')); directories.push(directory); return directory; };
const digest = (bytes: string) => createHash('sha256').update(bytes).digest('hex');
let cwd: string;

function fixture(tools = temporary()) {
  const root = join(tools, 'kicad-pns');
  mkdirSync(root, { recursive: true });
  // Hash-only fixtures: these bytes are never launched and are not native-engine proof.
  const files = { 'robot-pns.exe': 'not an executable: hash fixture', 'wxbase333u_vc14x_x64.dll': 'not a DLL: hash fixture', 'wxmsw333u_core_vc14x_x64.dll': 'another hash fixture' };
  for (const [name, bytes] of Object.entries(files)) writeFileSync(join(root, name), bytes);
  const manifest = { engine: 'kicad-pns', version: '10.0.8', sourceCommit: 'e432beac2668303194ba2040274f9e5efe773fc0', platform: 'win32-x64', executable: 'robot-pns.exe', files: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, digest(bytes)])) };
  const save = (value: unknown = manifest) => writeFileSync(join(root, 'manifest.json'), JSON.stringify(value));
  save();
  return { tools, root, manifest, save };
}

beforeEach(() => {
  cwd = temporary();
  vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  Object.defineProperty(process, 'platform', { value: 'win32' });
  Object.defineProperty(process, 'arch', { value: 'x64' });
});
afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(process, 'platform', platform);
  Object.defineProperty(process, 'arch', architecture);
  for (const directory of directories.splice(0)) {
    if (!resolve(directory).startsWith(resolve(tmpdir(), 'robot-pns-locator-'))) throw new Error('Unexpected test cleanup path');
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('verified KiCad PNS runtime location', () => {
  it('verifies every declared file before returning a managed executable with its exact provenance', async () => {
    const runtime = fixture();
    expect(await locatePns(runtime.tools)).toEqual({ available: true, path: join(runtime.root, 'robot-pns.exe'), version: '10.0.8', sourceCommit: 'e432beac2668303194ba2040274f9e5efe773fc0' });
    const file = join(runtime.root, 'wxmsw333u_core_vc14x_x64.dll');
    writeFileSync(file, 'tampered hash fixture');
    expect(await locatePns(runtime.tools)).toMatchObject({ available: false, error: expect.stringContaining('SHA256') });
  });

  it('checks the development runtime only when a requested managed runtime is absent', async () => {
    const development = fixture(join(cwd, '.tools'));
    expect((await locatePns()).path).toBe(join(development.root, 'robot-pns.exe'));
    expect((await locatePns(temporary())).path).toBe(join(development.root, 'robot-pns.exe'));
    const managed = fixture();
    managed.save({ ...managed.manifest, version: 'wrong' });
    const result = await locatePns(managed.tools);
    expect(result.available).toBe(false);
    expect(result.path).toBeUndefined();
  });

  it.each([
    ['engine', 'another-router'], ['version', '10.0.7'], ['sourceCommit', '0000000000000000000000000000000000000000'],
    ['platform', 'linux-x64'], ['executable', '../robot-pns.exe'], ['extra', true],
  ])('rejects unsupported manifest field %s', async (key, value) => {
    const runtime = fixture();
    runtime.save({ ...runtime.manifest, [key]: value });
    expect(await locatePns(runtime.tools)).toMatchObject({ available: false, error: expect.stringContaining('manifest') });
  });

  it.each(['../elsewhere.dll', 'subdir/runtime.dll', 'subdir\\runtime.dll', 'C:\\runtime.dll', 'runtime.dll', 'robot-pns.exe:stream', 'Robot-Pns.exe', 'wxbase334u_vc14x_x64.dll'])('rejects a traversal or unknown runtime filename %s', async (name) => {
    const runtime = fixture();
    runtime.save({ ...runtime.manifest, files: { ...runtime.manifest.files, [name]: digest('unused') } });
    expect(await locatePns(runtime.tools)).toMatchObject({ available: false, error: expect.stringContaining('file name or path') });
  });

  it('requires the executable and base runtime hashes and rejects invalid or absent file bytes', async () => {
    const runtime = fixture();
    const { ['robot-pns.exe']: _exe, ...withoutExecutable } = runtime.manifest.files;
    runtime.save({ ...runtime.manifest, files: withoutExecutable });
    expect((await locatePns(runtime.tools)).error).toContain('missing');
    runtime.save({ ...runtime.manifest, files: { ...runtime.manifest.files, 'robot-pns.exe': 'not sha256' } });
    expect((await locatePns(runtime.tools)).error).toContain('hash schema');
    runtime.save();
    rmSync(join(runtime.root, 'wxbase333u_vc14x_x64.dll'));
    expect((await locatePns(runtime.tools)).error).toContain('missing');
  });

  it('rejects unlisted native code while allowing a bundled license notice', async () => {
    const runtime = fixture();
    writeFileSync(join(runtime.root, 'LICENSE.txt'), 'Runtime license notice');
    expect((await locatePns(runtime.tools)).available).toBe(true);
    writeFileSync(join(runtime.root, 'unexpected.dll'), 'unverified native code');
    expect((await locatePns(runtime.tools)).error).toContain('unverified executable or DLL');
  });

  it('rejects invalid JSON and an oversized manifest without exposing an executable path', async () => {
    const runtime = fixture();
    writeFileSync(join(runtime.root, 'manifest.json'), '{');
    expect((await locatePns(runtime.tools)).available).toBe(false);
    writeFileSync(join(runtime.root, 'manifest.json'), ' '.repeat(65537));
    expect((await locatePns(runtime.tools)).error).toContain('64 KiB');
    expect((await locatePns(runtime.tools)).path).toBeUndefined();
    expect(readFileSync(join(runtime.root, 'robot-pns.exe'), 'utf8')).toContain('hash fixture');
  });

  it('reports unsupported hosts and a missing runtime explicitly', async () => {
    expect(await locatePns()).toMatchObject({ available: false, error: expect.stringContaining('missing') });
    Object.defineProperty(process, 'platform', { value: 'linux' });
    expect(await locatePns()).toMatchObject({ available: false, error: expect.stringContaining('Windows x64') });
    Object.defineProperty(process, 'platform', { value: 'win32' });
    Object.defineProperty(process, 'arch', { value: 'arm64' });
    expect(await locatePns()).toMatchObject({ available: false, error: expect.stringContaining('Windows x64') });
  });
});
