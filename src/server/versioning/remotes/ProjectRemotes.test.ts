import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, vi } from 'vitest';
import { ProjectRemotes } from './ProjectRemotes';
import { checkRemoteTarget } from './remoteTarget';

function runGit(args: string[], input?: string) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  return execFileSync('git', args, {
    encoding: 'utf8', windowsHide: true,
    env: { ...env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'f@test', GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'f@test' },
    input,
  }).trim();
}

let gitAvailable = false;
try { runGit(['--version']); gitAvailable = true; }
catch { /* Git is an optional runtime */ }

it('accepts normal Git host URLs and rejects ambiguous, credentialed, or unsafe destinations', () => {
  for (const url of ['https://github.com/team/robot.git', 'https://gitlab.example:8443/group/robot.git',
    'git@gitlab.com:group/robot.git', 'ssh://git@example.com:2222/team/robot.git', 'git@[::1]:robots/main.git']) {
    expect(checkRemoteTarget({ url, branch: 'team/dev' })).toEqual({ url, branch: 'team/dev' });
  }
  expect(checkRemoteTarget({ url: 'https://team@dev.azure.com/team/research/_git/robot', branch: 'main' })).toEqual({
    url: 'https://dev.azure.com/team/research/_git/robot', branch: 'main',
  });
  for (const url of ['https://person:secret@example.com/team/robot.git', 'https://person@example.com/team/robot.git',
    'https://token@dev.azure.com/team/research/_git/robot', 'https://team:secret@dev.azure.com/team/research/_git/robot',
    'https://example.com/team/robot.git?token=secret', 'https://example.com/team/robot.git#token',
    'https://example.com/team/robot.git?', 'ssh://git:secret@example.com/team/robot.git',
    'ssh://git@-example/robot.git', 'git@host:--help', 'git@host:team/a;whoami', 'ext::host',
    'C:/my-repo.git', 'file:///c:/robot.git', 'http://example.com/team/robot.git', '--all']) {
    expect(() => checkRemoteTarget({ url, branch: 'main' }), url).toThrow(/repository URL/);
  }
  for (const branch of ['', '--all', 'HEAD', '../main', 'main.lock', 'name..other', 'main:evil', '@{-1}', 'more//parts']) {
    expect(() => checkRemoteTarget({ url: 'https://example.com/team/robot.git', branch }), branch).toThrow(/branch/);
  }
});

it.skipIf(!gitAvailable)('publishes exact commits, fetches an incoming branch, and preserves both histories on divergence', { timeout: 40_000 }, async () => {
  const fixture = mkdtempSync(join(tmpdir(), 'robot-studio-remote-'));
  try {
    const local = join(fixture, 'local design.git');
    const remote = join(fixture, 'online repository.git');
    const other = join(fixture, 'another repository.git');
    for (const repo of [local, remote, other]) runGit(['init', '--bare', '--template=', '--initial-branch=main', repo]);
    const git = (repo: string, args: string[], input?: string) => runGit([`--git-dir=${repo}`, ...args], input);
    const commit = (repo: string, branch: string, message: string, parent?: string) => {
      const tree = git(repo, ['mktree'], '');
      const id = git(repo, ['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', message]);
      git(repo, ['update-ref', `refs/heads/${branch}`, id]);
      return id;
    };
    const sync = new ProjectRemotes(true);
    const destination = { url: pathToFileURL(remote).href, branch: 'group/design' };
    expect(await sync.test(local, destination)).toEqual({ remote: destination, branchExists: false, empty: true });
    expect((await sync.status(local)).remote).toBeUndefined();
    await sync.configure(local, destination);
    await expect(sync.fetch(local)).rejects.toThrow('branch does not exist');
    const first = commit(local, 'main', 'Robot prototype');
    await expect(sync.test(local, destination, '0'.repeat(40))).rejects.toThrow('current commit changed');
    expect(await sync.test(local, destination, first)).toEqual({ remote: destination, branchExists: false, empty: true, pushChecked: true });
    expect(git(remote, ['for-each-ref'])).toBe('');
    expect((await sync.status(local)).incoming).toBeUndefined();
    await expect(sync.push(local, { ...destination, branch: 'untested', head: first })).rejects.toThrow('remote changed');
    await expect(sync.push(local, { ...destination, head: '0'.repeat(40) })).rejects.toThrow('commit changed');
    // Discard inherited repository/config overrides, even when valid environment values try to redirect the push.
    vi.stubEnv('GIT_DIR', other);
    vi.stubEnv('GIT_CONFIG_COUNT', '1');
    vi.stubEnv('GIT_CONFIG_KEY_0', `url.${pathToFileURL(other).href}.insteadOf`);
    vi.stubEnv('GIT_CONFIG_VALUE_0', destination.url);
    await sync.push(local, { ...destination, head: first });
    expect(git(remote, ['rev-parse', 'refs/heads/group/design'])).toBe(first);
    expect(git(other, ['for-each-ref'])).toBe('');
    expect(await sync.status(local)).toMatchObject({ remote: destination, incoming: first, ahead: 0, behind: 0, diverged: false });
    git(remote, ['symbolic-ref', 'HEAD', `refs/heads/${destination.branch}`]);
    expect(await sync.test(local, destination)).toEqual({ remote: destination, branchExists: true, defaultBranch: destination.branch, empty: false });
    expect(await sync.test(local, { ...destination, branch: 'another' })).toMatchObject({ branchExists: false, defaultBranch: destination.branch, empty: false });
    const incoming = commit(remote, destination.branch, 'Better circuit', first);
    const outgoing = commit(local, 'main', 'New motor base', first);
    expect(await sync.fetch(local)).toBe(incoming);
    expect(await sync.status(local)).toMatchObject({ incoming, ahead: 1, behind: 1, diverged: true });
    await expect(sync.push(local, { ...destination, head: outgoing })).rejects.toThrow(/remote branch has commits/i);
    await expect(sync.test(local, destination, outgoing)).rejects.toThrow(/remote branch has commits/i);
    expect(git(remote, ['rev-parse', 'refs/heads/group/design'])).toBe(incoming);
    expect(git(local, ['rev-parse', 'HEAD'])).toBe(outgoing);
    await sync.configure(local, { url: pathToFileURL(other).href, branch: 'main' });
    expect((await sync.status(local)).incoming).toBeUndefined();
  } finally {
    vi.unstubAllEnvs();
    rmSync(fixture, { recursive: true, force: true });
  }
});
