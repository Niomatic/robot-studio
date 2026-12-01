import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { readSavedPackage } from '../package/snapshot';
import type { ProjectStore } from '../store';
import { versionArea } from '@core/versioning/areas';
import { ProjectChanges, type ProjectChange } from './changes/ProjectChanges';
import type { LineStat } from './changes/lineStats';
import { GitRepository } from './GitRepository';
import { ProjectRemotes } from './remotes/ProjectRemotes';
import { installVersion, readRevision } from './workspace';

const CODE_DIRECTORY = 'code/';
export const versionTarget = { projectId: z.string().min(1), revision: z.number().int().nonnegative() };
const commit = z.string().regex(/^[0-9a-f]{40}$/, 'Use a full Git commit ID.');
const branch = z.string().trim().min(1).max(120);
const scope = z.literal('code').optional();
export const checkpointInput = {
  ...versionTarget,
  message: z.string().trim().min(1).max(240).regex(/^[^\u0000-\u001f\u007f]+$/, 'Use a single line without control characters.'),
  expected: z.strictObject({ branch, head: commit.nullable() }).optional(),
};
export const branchInput = { ...versionTarget, branch };
export const remoteInput = { ...branchInput, url: z.string().trim().min(1).max(2048) };
export const remoteTestInput = { ...remoteInput, head: commit.optional() };
export const pushInput = { ...remoteInput, head: commit };
export const revisionInput = { ...versionTarget, commit };
const changeTarget = { ...versionTarget, commit: commit.optional(), scope };
export const changesInput = { ...changeTarget, stats: z.boolean().optional() };
export const diffInput = { ...changeTarget, path: z.string().min(1).max(240) };
const offset = z.number().int().min(0).max(1_000_000);
export const historyInput = { ...versionTarget, offset, scope };
export const graphInput = { ...versionTarget, offset };
const targetSchema = z.strictObject(versionTarget);
const checkpointSchema = z.strictObject(checkpointInput);
const branchSchema = z.strictObject(branchInput);
const remoteSchema = z.strictObject(remoteInput);
const remoteTestSchema = z.strictObject(remoteTestInput);
const pushSchema = z.strictObject(pushInput);
const revisionSchema = z.strictObject(revisionInput);
const changesSchema = z.strictObject(changesInput);
const diffSchema = z.strictObject(diffInput);
const historySchema = z.strictObject(historyInput);
const graphSchema = z.strictObject(graphInput);
type Target = z.output<typeof targetSchema>;
type Current = Target & { folder: string };

/** Each change with its engineering area, and its changed lines when they were counted (null: binary). */
function described(changes: ProjectChange[], lines?: ReadonlyMap<string, LineStat | null>) {
  return changes.map((change) => ({ ...change, area: versionArea(change.path), ...(lines?.get(change.path) ?? {}) }));
}

/** Both clients capture one live revision before handing work to Git. */
export class ProjectVersioning {
  private readonly git = new GitRepository();
  private readonly changeset = new ProjectChanges();
  private busy = false;

  constructor(
    private readonly store: ProjectStore,
    private readonly changed: () => void,
    private readonly beforeCheckout: () => void,
    private readonly remotes = new ProjectRemotes(),
  ) {}

  status() {
    return this.statusOf(this.current());
  }

  initialize(input: unknown) {
    return this.write(input, targetSchema, async (_target, current) => {
      const status = await this.statusOf(current);
      if (status.state !== 'disabled') return status;
      this.checkCurrent(current);
      this.store.ensureVersionFolder();
      await this.git.initialize(current.folder);
      if (this.store.folderPath === current.folder) this.changed();
      return this.statusOf(current);
    });
  }

  commit(input: unknown) {
    return this.write(input, checkpointSchema, async ({ message, expected }, { folder }) => {
      const files = this.store.versionSnapshot();
      const result = await this.git.commit(folder, files, message, expected);
      if (result.created && this.store.folderPath === folder) this.changed();
      return result;
    });
  }

  async changes(input: unknown) {
    const target = changesSchema.parse(input);
    this.checkCurrent(target);
    const { folder } = this.current();
    const directory = target.scope && CODE_DIRECTORY;
    const repo = await this.git.requireRepository(folder);
    if (target.commit) {
      const changes = await this.changeset.between(repo, target.commit, directory);
      return { changes: described(changes, target.stats ? await this.changeset.commitLines(repo, target.commit, directory) : undefined) };
    }
    this.checkCurrent(target);
    const snapshot = this.store.versionSnapshot(directory);
    const { branch, head } = await this.git.currentBranch(repo);
    const changes = await this.changeset.list(repo, head ?? undefined, snapshot, directory);
    const lines = target.stats ? await this.changeset.workingLines(repo, head ?? undefined, snapshot, changes) : undefined;
    return { branch, head, changes: described(changes, lines) };
  }

  /** Every local branch with the linked remote's branch, as a page of commits with their parents (brief 271). */
  async graph(input: unknown) {
    const target = graphSchema.parse(input);
    this.checkCurrent(target);
    const repo = await this.git.requireRepository(this.current().folder);
    const { incoming } = await this.remotes.status(repo);
    return this.git.graph(repo, incoming ? [incoming] : [], target.offset);
  }

  async history(input: unknown) {
    const target = historySchema.parse(input);
    this.checkCurrent(target);
    const { folder } = this.current();
    const repo = await this.git.requireRepository(folder);
    return this.git.history(repo, await this.git.head(repo), target.offset, target.scope && CODE_DIRECTORY);
  }

  async diff(input: unknown) {
    const target = diffSchema.parse(input);
    const directory = target.scope && CODE_DIRECTORY;
    if (directory && !target.path.startsWith(directory)) throw new Error('This file is outside the Code workspace.');
    this.checkCurrent(target);
    const { folder } = this.current();
    const repo = await this.git.requireRepository(folder);
    this.checkCurrent(target);
    if (target.commit) return this.changeset.historicalDiff(repo, target.commit, target.path);
    const snapshot = this.store.versionSnapshot(directory);
    return this.changeset.diff(repo, await this.git.head(repo), snapshot, target.path);
  }

  configure(input: unknown) {
    return this.write(input, remoteSchema, async ({ url, branch }, current) => {
      await this.remotes.configure(await this.git.requireRepository(current.folder), { url, branch });
      return this.reportChange(current);
    });
  }

  testRemote(input: unknown) {
    return this.write(input, remoteTestSchema, async ({ url, branch, head }, current) => {
      const local = await this.git.status(current.folder);
      this.checkCurrent(current);
      if (local.state === 'unavailable') throw new Error('Install Git to check a repository connection.');
      if (local.state === 'ready') return this.remotes.test(await this.git.requireRepository(current.folder), { url, branch }, head);
      if (head) throw new Error('Create the first commit before checking push access.');
      // Clone can check a repository before the open project has Git.
      const temporary = mkdtempSync(join(this.store.dataDir, '.rs-remote-check-'));
      try {
        await this.git.initialize(temporary);
        return await this.remotes.test(await this.git.requireRepository(temporary), { url, branch });
      } finally {
        rmSync(temporary, { recursive: true, force: true });
      }
    });
  }

  push(input: unknown, approve?: (preview: { url: string; branch: string; head: string }) => Promise<void>) {
    return this.write(input, pushSchema, async ({ url, branch, head }, current) => {
      const repo = await this.git.requireRepository(current.folder);
      const remote = (await this.remotes.status(repo)).remote;
      const latest = await this.git.head(repo);
      if (remote?.url !== url || remote.branch !== branch || latest !== head) throw new Error('The push preview changed. Refresh and review the commit and destination.');
      if (approve) await approve({ url, branch, head });
      this.checkCurrent(current);
      await this.remotes.push(repo, { url, branch, head });
      return this.reportChange(current);
    });
  }

  fetch(input: unknown) {
    return this.write(input, targetSchema, async (_target, current) => {
      await this.remotes.fetch(await this.git.requireRepository(current.folder));
      return this.reportChange(current);
    });
  }

  pull(input: unknown, origin: string) {
    return this.write(input, targetSchema, async (_target, current) => {
      const { repo, status, previous } = await this.cleanWorkspace(current);
      const incoming = await this.remotes.fetch(repo);
      const remote = await this.remotes.status(repo);
      if (remote.diverged) {
        this.changed();
        throw new Error('The branches diverged. Merge them with Git before pulling, or open the fetched commit as a separate project.');
      }
      if (remote.ahead || incoming === status.head) return this.reportChange(current);
      const next = await readRevision(repo, incoming);
      this.checkCurrent(current);
      this.checkIdentity(next.project.id, current);
      await this.git.pointBranch(repo, status.branch!, incoming, status.head);
      try {
        this.applyToLive(current, previous, next.files, origin);
      } catch (error) {
        await this.git.pointBranch(repo, status.branch!, status.head!, incoming);
        throw error;
      }
      return this.reportChange(this.current());
    });
  }

  createBranch(input: unknown) {
    return this.write(input, branchSchema, async ({ branch }, current) => {
      const repo = await this.git.requireRepository(current.folder);
      const head = await this.git.head(repo);
      if (!head) throw new Error('Make the first commit before creating a branch.');
      await this.git.createBranch(repo, branch, head);
      await this.git.selectBranch(repo, branch);
      return this.reportChange(current);
    });
  }

  switchBranch(input: unknown, origin: string) {
    return this.write(input, branchSchema, async ({ branch }, current) => {
      const { repo, status, previous } = await this.cleanWorkspace(current);
      if (branch === status.branch) return this.statusOf(current);
      const head = status.branches?.find((entry) => entry.name === branch)?.head;
      if (!head) throw new Error('That local branch does not exist.');
      const next = await readRevision(repo, head);
      this.checkCurrent(current);
      this.checkIdentity(next.project.id, current);
      await this.git.selectBranch(repo, branch);
      try {
        this.applyToLive(current, previous, next.files, origin);
      } catch (error) {
        await this.git.selectBranch(repo, status.branch!);
        throw error;
      }
      return this.reportChange(this.current());
    });
  }

  openRevision(input: unknown, origin: string) {
    return this.write(input, revisionSchema, async ({ commit }, current) => {
      const repo = await this.git.requireRepository(current.folder);
      const { files } = await readRevision(repo, commit);
      this.checkCurrent(current);
      this.store.flush(true);
      const folder = mkdtempSync(join(this.store.projectsDir, '.rs-restore-'));
      try {
        return installVersion(folder, files, () => ({ file: this.store.openCopy(folder, origin) }));
      } finally {
        rmSync(folder, { force: true, recursive: true });
      }
    });
  }

  clone(input: unknown, origin: string) {
    return this.write(input, remoteSchema, async ({ url, branch }, current) => {
      const folder = mkdtempSync(join(this.store.projectsDir, 'git-robot-'));
      try {
        await this.git.initialize(folder);
        const repo = await this.git.requireRepository(folder);
        await this.remotes.configure(repo, { url, branch });
        const head = await this.remotes.fetch(repo);
        const { files } = await readRevision(repo, head);
        await this.git.pointBranch(repo, branch, head);
        await this.git.selectBranch(repo, branch);
        this.checkCurrent(current);
        this.store.flush(true);
        return installVersion(folder, files, () => ({ file: this.store.openFile(folder, origin) }));
      } catch (error) {
        if (this.store.folderPath !== folder) rmSync(folder, { force: true, recursive: true });
        throw error;
      }
    });
  }

  private async cleanWorkspace(current: Current) {
    const snapshot = this.store.versionSnapshot();
    const repo = await this.git.requireRepository(current.folder);
    const status = await this.git.status(current.folder);
    if (!status.head) throw new Error('Make the first commit before changing this working project. Use Clone to open an existing remote project.');
    if ((await this.changeset.list(repo, status.head, snapshot)).length) throw new Error('Commit the working changes before switching or pulling.');
    this.checkCurrent(current);
    this.store.flush(true);
    const previous = readSavedPackage(current.folder);
    if ((await this.changeset.list(repo, status.head, previous)).length) throw new Error('The saved project files differ from the current commit.');
    return { repo, status, previous };
  }

  private checkIdentity(id: string, current: Current) {
    if (id !== current.projectId) throw new Error('This revision belongs to another robot. Open it as a copy or clone the remote.');
  }

  private applyToLive(current: Current, previous: ReadonlyMap<string, Uint8Array>, files: ReadonlyMap<string, Uint8Array>, origin: string) {
    this.checkCurrent(current);
    this.beforeCheckout();
    installVersion(current.folder, files, () => this.store.openFile(current.folder, origin), previous);
  }

  private current(): Current {
    return { projectId: this.store.project.id, revision: this.store.rev, folder: this.store.folderPath };
  }

  private async statusOf({ projectId, revision, folder }: Current) {
    const local = await this.git.status(folder);
    const remote = local.state === 'ready' ? await this.remotes.status(await this.git.requireRepository(folder)) : {};
    return { ...local, ...remote, projectId, revision };
  }

  private reportChange(current: Current) {
    if (this.store.folderPath === current.folder) this.changed();
    return this.statusOf(current);
  }

  private checkCurrent({ projectId, revision }: Target) {
    if (projectId !== this.store.project.id || revision !== this.store.rev) {
      throw new Error('The project changed. Refresh the version history and try again.');
    }
  }

  private async write<S extends z.ZodType<Target>, T>(
    input: unknown, schema: S,
    run: (target: z.output<S>, current: Current) => Promise<T>,
  ): Promise<T> {
    const target = schema.parse(input) as z.output<S>;
    this.checkCurrent(target);
    const current = this.current();
    if (this.busy) throw new Error('Another version operation is running. Try again when it finishes.');
    this.busy = true;
    try {
      return await run(target, current);
    } finally {
      this.busy = false;
    }
  }
}
