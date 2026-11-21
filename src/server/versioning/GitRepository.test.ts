import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { MANIFEST_NAME } from '@core/package';
import { ProjectStore } from '../store';
import { GitRepository } from './GitRepository';
import { readRevision } from './workspace';

const fixtures: string[] = [];
function fixture() {
  const path = mkdtempSync(join(tmpdir(), 'rs-git-'));
  fixtures.push(path);
  return path;
}

afterEach(() => {
  vi.unstubAllEnvs();
  for (const path of fixtures.splice(0)) rmSync(path, { recursive: true, force: true });
});

const model = Buffer.from([0, 10, 13, 128, 255]);
const modelPath = 'assets/models/پایه bracket.step';
const notePath = 'code/U1/-note.txt';
const manifest = Buffer.from(JSON.stringify({
  format: 'robot-studio-package/1', project: { name: 'Test' },
  files: [{ holds: 'asset', path: modelPath }, { holds: 'code', path: notePath }],
}));

function fixtureGit(...args: string[]) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  return execFileSync('git', args, { env: { ...env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' } });
}

function rawGit(folder: string, ...args: string[]) {
  return fixtureGit(`--git-dir=${join(folder, '.robotstudio', 'versions.git')}`, ...args);
}

let gitAvailable = false;
try {
  fixtureGit('--version');
  gitAvailable = true;
} catch { /* Git is optional for projects without history */ }

it.skipIf(!gitAvailable)('records byte-exact snapshots, omits unlisted files and restores history after moving the folder', { timeout: 20_000 }, async () => {
  const outer = fixture();
  const folder = join(outer, 'Robot with spaces');
  mkdirSync(folder);
  fixtureGit('init', '--quiet', '--template=', outer);
  vi.stubEnv('GIT_DIR', join(outer, '.git'));
  vi.stubEnv('GIT_CONFIG_COUNT', '1');
  vi.stubEnv('GIT_CONFIG_KEY_0', 'core.bare');
  vi.stubEnv('GIT_CONFIG_VALUE_0', 'false');
  writeFileSync(join(folder, 'local-secret.txt'), 'unlisted');
  const git = new GitRepository();
  expect(await git.status(folder)).toEqual({ state: 'disabled', history: [] });
  await git.initialize(folder);
  await git.initialize(folder);
  expect(await git.status(folder)).toEqual({ state: 'ready', branch: 'main', history: [], branches: [] });

  const files = new Map([
    [MANIFEST_NAME, manifest],
    [modelPath, model],
    [notePath, Buffer.from('first\r\nsecond\r\n')],
  ]);
  const first = await git.commit(folder, files, 'First version روبات');
  expect(first.created).toBe(true);
  expect(rawGit(folder, 'show', `${first.id}:${modelPath}`)).toEqual(model);
  expect(rawGit(folder, 'show', `${first.id}:${notePath}`)).toEqual(files.get(notePath));
  expect(rawGit(folder, 'ls-tree', '-r', '-z', '--name-only', first.id).toString().split('\0').filter(Boolean).sort())
    .toEqual([MANIFEST_NAME, modelPath, notePath].sort());
  expect(await git.commit(folder, files, 'Same package')).toEqual({ id: first.id, created: false });

  files.delete(notePath);
  files.set(MANIFEST_NAME, Buffer.from(JSON.stringify({
    format: 'robot-studio-package/1', project: { name: 'Test' }, files: [{ holds: 'asset', path: modelPath }],
  })));
  const latest = await git.commit(folder, files, 'Remove note');
  expect(latest.created).toBe(true);
  expect(rawGit(folder, 'rev-parse', 'main^').toString().trim()).toBe(first.id);
  expect(rawGit(folder, 'ls-tree', '-r', '--name-only', 'main', '--', notePath)).toHaveLength(0);
  expect(rawGit(folder, 'for-each-ref', '--format=%(refname)').toString().trim()).toBe('refs/heads/main');
  expect(existsSync(join(folder, MANIFEST_NAME))).toBe(false);
  expect(readFileSync(join(folder, 'local-secret.txt'), 'utf8')).toBe('unlisted');
  expect(fixtureGit('-C', outer, 'ls-files').toString()).toBe('');

  const moved = join(outer, 'Moved robot');
  renameSync(folder, moved);
  const status = await new GitRepository().status(moved);
  expect(status).toMatchObject({ state: 'ready', branch: 'main', head: latest.id, history: [
    { id: latest.id, summary: 'Remove note', author: expect.any(String), date: expect.any(String) },
    { id: first.id, summary: 'First version روبات' },
  ] });
  expect(Number.isNaN(Date.parse(status.history[0].date))).toBe(false);
});

it.skipIf(!gitAvailable)('refuses foreign Git configuration and invalid snapshot paths', { timeout: 20_000 }, async () => {
  const folder = fixture();
  const git = new GitRepository();
  await git.initialize(folder);
  await expect(git.commit(folder, new Map([[MANIFEST_NAME, manifest], ['.robotstudio/versions.git/config', model]]), 'Invalid path'))
    .rejects.toThrow('reserved project path');
  expect((await git.status(folder)).history).toEqual([]);
  const configPath = join(folder, '.robotstudio', 'versions.git', 'config');
  const foreignConfig = '[include]\npath = outside.config\n';
  writeFileSync(configPath, foreignConfig);
  await expect(git.status(folder)).rejects.toThrow('Robot Studio Git configuration');
  await expect(git.initialize(folder)).rejects.toThrow('Robot Studio Git configuration');
  expect(readFileSync(configPath, 'utf8')).toBe(foreignConfig);
});

it.skipIf(!gitAvailable).each(['hexapod', 'tripod-t2'])('checkpoints the complete %s sample package', { timeout: 20_000 }, async (sample) => {
  const store = new ProjectStore(fixture());
  store.openCopy(join(process.cwd(), 'samples', sample), 'test');
  const git = new GitRepository();
  await git.initialize(store.folderPath);
  const snapshot = store.versionSnapshot();
  const commit = await git.commit(store.folderPath, snapshot, `Checkpoint ${sample}`);
  const manifest = JSON.parse(rawGit(store.folderPath, 'show', `main:${MANIFEST_NAME}`).toString()) as { files: { path: string }[] };
  const tree = rawGit(store.folderPath, 'ls-tree', '-r', '-z', '--name-only', 'main').toString().split('\0').filter(Boolean);
  expect(tree.sort()).toEqual([MANIFEST_NAME, ...manifest.files.map(({ path }) => path)].sort());
  expect(manifest.files.length).toBeGreaterThan(70);
  const restored = await readRevision(await git.requireRepository(store.folderPath), commit.id);
  expect(restored.project.id).toBe(store.project.id);
  expect(restored.files.size).toBe(snapshot.size);
  for (const [path, bytes] of snapshot) expect(restored.files.get(path)).toEqual(bytes);
});

it.skipIf(!gitAvailable)('refuses metadata redirection through a directory junction', async ({ skip }) => {
  const folder = fixture();
  const other = fixture();
  try {
    symlinkSync(other, join(folder, '.robotstudio'), 'junction');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EPERM') return skip();
    throw error;
  }
  await expect(new GitRepository().initialize(folder)).rejects.toThrow('regular directory');
  expect(existsSync(join(other, 'versions.git'))).toBe(false);
});
