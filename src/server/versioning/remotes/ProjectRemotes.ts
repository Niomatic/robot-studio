import { createHash, randomUUID } from 'node:crypto';
import { lstat, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { localCommand, remoteCommand, remoteRefs, verifyRemotePush } from './remoteGit';
import { checkRemoteTarget, type RemoteTarget } from './remoteTarget';

const SETTINGS = 'robot-studio-origin.json';
const TRACKING = 'refs/robot-studio-remotes';
const OBJECT_ID = /^[0-9a-f]{40}$/;
const BRANCH_REF = 'refs/heads/';

export interface RemoteStatus {
  remote?: RemoteTarget;
  incoming?: string;
  ahead: number;
  behind: number;
  diverged: boolean;
  /** When this project last fetched from or pushed to the remote branch. */
  syncedAt?: string;
}

export interface RemoteTestResult {
  remote: RemoteTarget;
  branchExists: boolean;
  defaultBranch?: string;
  empty: boolean;
  pushChecked?: true;
}

async function entry(path: string) {
  try { return await lstat(path); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

async function objectId(repo: string, ref: string): Promise<string | undefined> {
  const id = await localCommand(repo, ['rev-parse', '--quiet', '--verify', `${ref}^{commit}`], true);
  if (!id) return undefined;
  if (!OBJECT_ID.test(id)) throw new Error('Git returned an invalid project revision.');
  return id;
}

async function trackingRef(repo: string, remote: RemoteTarget): Promise<string> {
  // A different URL or branch can have unrelated history.
  const key = createHash('sha256').update(`${remote.url}\n${remote.branch}`).digest('hex');
  const ref = `${TRACKING}/${key}`;
  const folder = await entry(join(repo, TRACKING));
  if (folder && !folder.isDirectory()) throw new Error('The remote tracking folder is invalid.');
  const file = await entry(join(repo, ref));
  if (file && (!file.isFile() || file.size > 130 || !OBJECT_ID.test((await readFile(join(repo, ref), 'utf8')).trim()))) {
    throw new Error('The remote tracking reference is invalid.');
  }
  return ref;
}

/** A single named origin for a validated, app-managed project repository. */
export class ProjectRemotes {
  constructor(private readonly localFixture = false) {}

  private async read(repo: string): Promise<RemoteTarget | undefined> {
    const path = join(repo, SETTINGS);
    const info = await entry(path);
    if (!info) return undefined;
    if (!info.isFile() || info.size > 4096) throw new Error('The project’s Git remote settings are invalid.');
    try {
      const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || !('url' in parsed) || !('branch' in parsed) ||
        typeof parsed.url !== 'string' || typeof parsed.branch !== 'string') throw new Error();
      return checkRemoteTarget({ url: parsed.url, branch: parsed.branch }, this.localFixture);
    } catch {
      throw new Error('The project’s Git remote settings are invalid.');
    }
  }

  async configure(repo: string, target: RemoteTarget): Promise<void> {
    const remote = checkRemoteTarget(target, this.localFixture);
    const temporary = join(repo, `${SETTINGS}.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, `${JSON.stringify(remote)}\n`, { flag: 'wx' });
      await rename(temporary, join(repo, SETTINGS));
    } finally {
      await rm(temporary, { force: true });
    }
  }

  /** Inspect the advertised branches, then optionally test receive-pack without sending an update. */
  async test(repo: string, target: RemoteTarget, head?: string): Promise<RemoteTestResult> {
    const remote = checkRemoteTarget(target, this.localFixture);
    if (head !== undefined && !OBJECT_ID.test(head)) throw new Error('Choose a valid commit before checking push access.');
    const output = await remoteRefs(repo, remote.url);
    const refs = output.split(/\r?\n/).map((line) => line.split('\t'));
    const branches = refs.flatMap(([, ref]) => ref?.startsWith(BRANCH_REF) ? [ref.slice(BRANCH_REF.length)] : []);
    const symbolicHead = refs.find(([value, ref]) => ref === 'HEAD' && value.startsWith(`ref: ${BRANCH_REF}`))?.[0];
    const defaultBranch = symbolicHead?.slice(`ref: ${BRANCH_REF}`.length);
    const result: RemoteTestResult = { remote, branchExists: branches.includes(remote.branch), empty: branches.length === 0 };
    if (defaultBranch) result.defaultBranch = defaultBranch;
    if (head !== undefined) {
      if (head !== await objectId(repo, 'HEAD')) throw new Error('The current commit changed. Refresh before checking push access.');
      await verifyRemotePush(repo, remote.url, `${head}:${BRANCH_REF}${remote.branch}`);
      result.pushChecked = true;
    }
    return result;
  }

  async status(repo: string): Promise<RemoteStatus> {
    const remote = await this.read(repo);
    const empty = { ahead: 0, behind: 0, diverged: false };
    if (!remote) return empty;
    const ref = await trackingRef(repo, remote);
    const [head, incoming] = await Promise.all([objectId(repo, 'HEAD'), objectId(repo, ref)]);
    if (!incoming) return { ...empty, remote };
    // Fetch and push both rewrite the tracking reference, so its file's time is the last exchange with the remote.
    const tracked = await entry(join(repo, ref));
    const synced = tracked ? { syncedAt: tracked.mtime.toISOString() } : {};
    if (!head) {
      const behind = Number(await localCommand(repo, ['rev-list', '--count', incoming]));
      return { ahead: 0, behind, diverged: false, remote, incoming, ...synced };
    }
    const [ahead, behind] = (await localCommand(repo, ['rev-list', '--left-right', '--count', `${head}...${incoming}`])).split(/\s+/).map(Number);
    return { remote, incoming, ahead, behind, diverged: ahead > 0 && behind > 0, ...synced };
  }

  async push(repo: string, target: RemoteTarget & { head: string }): Promise<void> {
    const remote = await this.read(repo);
    if (!remote || target.url !== remote.url || target.branch !== remote.branch) throw new Error('The Git remote changed. Refresh and review the new push destination.');
    if (!OBJECT_ID.test(target.head) || target.head !== await objectId(repo, 'HEAD')) throw new Error('The current commit changed. Refresh and review the commit before pushing.');
    const ref = await trackingRef(repo, remote);
    await remoteCommand(repo, 'push', remote.url, `${target.head}:${BRANCH_REF}${remote.branch}`);
    try { await localCommand(repo, ['update-ref', '--no-deref', ref, target.head]); }
    catch { throw new Error('The commit was pushed. Fetch the remote to refresh the local tracking information.'); }
  }

  async fetch(repo: string): Promise<string> {
    const remote = await this.read(repo);
    if (!remote) throw new Error('Link a Git remote before fetching.');
    const ref = await trackingRef(repo, remote);
    await remoteCommand(repo, 'fetch', remote.url, `+${BRANCH_REF}${remote.branch}:${ref}`);
    const incoming = await objectId(repo, ref);
    if (!incoming) throw new Error('Git did not return the remote branch. Fetch it again.');
    return incoming;
  }
}
