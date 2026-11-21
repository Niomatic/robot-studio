import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, vi } from 'vitest';
import { ProjectStore } from '../store';
import { ProjectVersioning } from './ProjectVersioning';
import { ProjectRemotes } from './remotes/ProjectRemotes';

const git = (args: string[]) => execFileSync('git', args, {
  windowsHide: true,
  env: {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
  },
});
let installed = false;
try { git(['--version']); installed = true; } catch { /* Git is optional */ }

it.skipIf(!installed)('commits, publishes, clones, pulls, and switches whole robot projects', { timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-studio-git-flow-'));
  const write = (store: ProjectStore, name: string) => store.dispatch({ type: 'project.meta', name }, 'test');
  const target = (store: ProjectStore) => ({ projectId: store.project.id, revision: store.rev });
  const checkedOut = vi.fn();
  try {
    const remoteDir = join(dir, 'remote.git');
    git(['init', '--bare', '--template=', '--initial-branch=main', remoteDir]);
    const remote = { url: pathToFileURL(remoteDir).href, branch: 'main' };
    const source = new ProjectStore(join(dir, 'one'));
    const client = new ProjectVersioning(source, () => {}, () => {}, new ProjectRemotes(true));
    expect(await client.testRemote({ ...target(source), ...remote })).toMatchObject({ remote, empty: true, branchExists: false });
    expect((await client.status()).state).toBe('disabled');
    await client.initialize(target(source));
    write(source, 'First robot');
    expect((await client.changes(target(source))).changes).toContainEqual(expect.objectContaining({ path: 'project.rsproj', status: 'added' }));
    const first = await client.commit({ ...target(source), message: 'Initial robot' });
    expect(await client.testRemote({ ...target(source), ...remote, head: first.id }))
      .toMatchObject({ empty: true, pushChecked: true });
    expect(git([`--git-dir=${remoteDir}`, 'for-each-ref']).toString()).toBe('');
    await client.configure({ ...target(source), ...remote });
    await client.push({ ...target(source), ...remote, head: first.id });

    const outside = join(dir, 'outside');
    git(['clone', remote.url, outside]);
    writeFileSync(join(outside, 'README.md'), 'Repository notes\n');
    git(['-C', outside, 'add', '--', 'README.md']);
    git(['-C', outside, '-c', 'user.name=Tester', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'Add repository notes']);
    git(['-C', outside, 'push', 'origin', 'main']);
    await client.pull(target(source), 'test');
    expect((await client.changes(target(source))).changes).toEqual([]);

    const other = new ProjectStore(join(dir, 'two'));
    const downstream = new ProjectVersioning(other, () => {}, checkedOut, new ProjectRemotes(true));
    await downstream.clone({ ...target(other), ...remote }, 'test');
    expect(other.project.name).toBe('First robot');
    expect((await downstream.changes(target(other))).changes).toEqual([]);

    write(source, 'Updated robot');
    await expect(client.pull(target(source), 'test')).rejects.toThrow('Commit the working changes');
    const diff = await client.diff({ ...target(source), path: 'project.rsproj' });
    expect(diff.patch).toContain('Updated robot');
    const second = await client.commit({ ...target(source), message: 'Update main' });
    await client.push({ ...target(source), ...remote, head: second.id });
    expect(git([`--git-dir=${remoteDir}`, 'show', 'main:README.md']).toString()).toBe('Repository notes\n');
    expect(await downstream.fetch(target(other))).toMatchObject({ behind: 1, incoming: second.id });
    await downstream.pull(target(other), 'test');
    expect(other.project.name).toBe('Updated robot');
    expect(checkedOut).toHaveBeenCalledTimes(1);
    expect((await downstream.changes(target(other))).changes).toEqual([]);

    await downstream.createBranch({ ...target(other), branch: 'design/next' });
    write(other, 'Alternate design');
    await expect(downstream.switchBranch({ ...target(other), branch: 'main' }, 'test')).rejects.toThrow('Commit the working changes');
    await downstream.commit({ ...target(other), message: 'Alternate design' });
    await downstream.switchBranch({ ...target(other), branch: 'main' }, 'test');
    expect(other.project.name).toBe('Updated robot');
    await downstream.switchBranch({ ...target(other), branch: 'design/next' }, 'test');
    expect(other.project.name).toBe('Alternate design');
    const historyPage = await downstream.history({ ...target(other), offset: 1 });
    expect(historyPage.history[0].id).toBe(second.id);

    const currentFolder = other.folderPath;
    await downstream.openRevision({ ...target(other), commit: first.id }, 'test');
    expect(other.project.name).toBe('First robot');
    expect(other.folderPath).not.toBe(currentFolder);
    expect(other.project.id).not.toBe(source.project.id);
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
});
