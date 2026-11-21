import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { MANIFEST_NAME, PACKAGE_FORMAT } from '@core/package';
import { ProjectStore } from '../../store';
import { GitRepository } from '../GitRepository';
import { listGitTree, packageTreePaths, ProjectChanges, readGitBlob } from './ProjectChanges';

const gitAvailable = spawnSync('git', ['--version'], { windowsHide: true }).status === 0;
const fixtures: string[] = [];
const changes = new ProjectChanges();

async function fixture() {
  const folder = await mkdtemp(join(tmpdir(), 'rs-git-changes-'));
  fixtures.push(folder);
  const git = new GitRepository();
  await git.initialize(folder);
  return { git, folder, repo: join(folder, '.robotstudio', 'versions.git') };
}

function manifestOf(files: Iterable<string>): Buffer {
  return Buffer.from(JSON.stringify({
    format: PACKAGE_FORMAT,
    project: { id: 'robot' },
    files: [...files].filter((path) => path !== MANIFEST_NAME).map((path) => ({ path, holds: 'file' })),
  }) + '\n');
}

afterEach(async () => {
  for (const path of fixtures.splice(0)) await rm(path, { recursive: true, force: true });
});

it.skipIf(!gitAvailable)('lists exact package changes and compares the live snapshot or any commit', { timeout: 25_000 }, async () => {
  const { repo, git, folder } = await fixture();
  const code = 'code/controller/پایه control.ino';
  const model = 'assets/models/chassis.step';
  const removed = 'electrical/schematic/notes.md';
  const pcb = 'electrical/pcb/board.json';
  const binary = 'extensions/extra/bytes.custom';
  const original = new Map<string, Buffer>([
    [code, Buffer.from('const speed = 10;\r\n')],
    [model, Buffer.from('ISO-10303-21;')],
    [removed, Buffer.from('Original note\n')],
    [binary, Buffer.from([0, 3, 255])],
  ]);
  original.set(MANIFEST_NAME, manifestOf(original.keys()));
  const first = await git.commit(folder, original, 'Original design');
  const rootFiles = await changes.between(repo, first.id);
  expect(rootFiles).toContainEqual({ path: binary, status: 'added', binary: true });
  expect(rootFiles.map((f) => f.status)).toEqual(Array(original.size).fill('added'));
  const tree = await listGitTree(repo, first.id);
  expect(tree.get(code)).toMatchObject({ mode: '100644', type: 'blob', size: original.get(code)!.length });
  await expect(readGitBlob(repo, tree.get(code)!, 1024)).resolves.toEqual(original.get(code));

  const current = new Map(original);
  current.set(code, Buffer.from('const speed = 15;\r\n'));
  current.set(pcb, Buffer.from('{"traces":[]}\n'));
  current.set(model, Buffer.from('ISO-10303-21;changed'));
  current.delete(removed);
  current.delete(binary);
  current.set(MANIFEST_NAME, manifestOf(current.keys()));
  const expected = [
    { path: model, status: 'modified', binary: true },
    { path: code, status: 'modified', binary: false },
    { path: pcb, status: 'added', binary: false },
    { path: removed, status: 'deleted', binary: false },
    { path: binary, status: 'deleted', binary: true },
    { path: MANIFEST_NAME, status: 'modified', binary: false },
  ];
  expect(await changes.list(repo, first.id, current)).toEqual(expected);
  expect(await changes.list(repo, first.id, original)).toEqual([]);
  expect((await changes.list(repo, undefined, current)).every((file) => file.status === 'added')).toBe(true);
  expect(await changes.diff(repo, first.id, current, model)).toEqual(expected[0]);
  const codeDiff = await changes.diff(repo, first.id, current, code);
  expect(codeDiff.patch).toContain(`--- a/${code}\n+++ b/${code}\n`);
  expect(codeDiff.patch).toContain('-const speed = 10;\r\n+const speed = 15;\r\n');
  expect((await changes.diff(repo, first.id, current, pcb)).patch).toContain('--- /dev/null');
  expect((await changes.diff(repo, first.id, current, removed)).patch).toContain('+++ /dev/null');
  await expect(changes.diff(repo, first.id, original, MANIFEST_NAME)).rejects.toThrow('no changes');
  await expect(changes.diff(repo, '/wrong-head', current, code)).rejects.toThrow('Git commit or object ID');
  await expect(changes.diff(repo, first.id, current, '../outside')).rejects.toThrow('project folder');

  const second = await git.commit(folder, current, 'Adjusted controller and board');
  expect(await changes.between(repo, second.id)).toEqual(expected);
  expect(await changes.historicalDiff(repo, second.id, code)).toEqual(codeDiff);
  expect((await changes.historicalDiff(repo, first.id, code, second.id)).patch).toContain('+const speed = 10;');
});

it.skipIf(!gitAvailable)('ignores unrelated Git files and executable bits in the live project', { timeout: 20_000 }, async () => {
  const { repo, git, folder } = await fixture();
  const store = new ProjectStore(folder);
  const packageFiles = store.versionSnapshot();
  const readme = 'README.md';
  const foreign = new Map(packageFiles).set(readme, Buffer.from('Repository documentation\n'));
  const first = await git.commit(folder, foreign, 'Open the project source tree');
  const base = await listGitTree(repo, first.id);
  const path = 'mechanical/assembly.json';
  const entry = base.get(path)!;
  const modeOnlyCommit = spawnSync('git', [`--git-dir=${repo}`, 'fast-import', '--quiet', '--done'], {
    input: `commit refs/heads/main\ncommitter Robot Studio <robot-studio@localhost> 1000000000 +0000\ndata 4\nMode\nfrom ${first.id}\nM 100755 ${entry.hash} ${path}\n\ndone\n`,
    windowsHide: true, encoding: 'utf8',
  });
  expect(modeOnlyCommit.stderr).toBe('');
  expect(modeOnlyCommit.status).toBe(0);
  const { head } = await git.status(folder);
  expect((await listGitTree(repo, head)).get(path)?.mode).toBe('100755');
  expect(await packageTreePaths(repo, head!)).toEqual(new Set(packageFiles.keys()));
  expect(await changes.list(repo, head, packageFiles)).toEqual([]);
  await expect(changes.diff(repo, head, packageFiles, readme)).rejects.toThrow('no changes');
  await expect(changes.diff(repo, head, packageFiles, path)).rejects.toThrow('no changes');
  const edited = new Map(packageFiles).set(path, Buffer.from('Local assembly edit\n'));
  expect((await changes.diff(repo, head, edited, path)).patch).not.toContain('mode 100');
  expect(await changes.between(repo, first.id)).toContainEqual({ path: readme, status: 'added', binary: false });
  expect(await changes.between(repo, head!)).toEqual([{ path, status: 'modified', binary: false }]);
});

it.skipIf(!gitAvailable)('bounds the preview of long changes without hiding them from the changes list', { timeout: 20_000 }, async () => {
  const { repo } = await fixture();
  const config = 'code/controller/settings.txt';
  const large = 'code/controller/large.txt';
  const current = new Map([
    [config, Buffer.from('adjustment for one entry\n'.repeat(18_000))],
    [large, Buffer.alloc(3 * 1024 * 1024, 97)],
  ]);
  expect(await changes.list(repo, undefined, current)).toHaveLength(2);
  const patch = await changes.diff(repo, undefined, current, config);
  expect(patch.truncated).toBe(true);
  expect(patch.patch).toContain('+adjustment for one entry');
  expect(Buffer.byteLength(patch.patch!)).toBeLessThan(300_000);
  expect(await changes.diff(repo, undefined, current, large)).toMatchObject({ binary: false, truncated: true });
});
