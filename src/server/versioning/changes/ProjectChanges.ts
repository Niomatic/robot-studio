import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { checkPath } from '@core/package';
import { runGitBytes } from '../GitRepository';
import { gitPatch, MAX_DIFF_FILE } from './gitPatch';
import { firstGitParent, gitObjectId, listGitTree, packageTreePaths, readGitBlob, type GitTreeEntry } from './gitTree';

export { listGitTree, packageTreePaths, readGitBlob, type GitTreeEntry } from './gitTree';

export interface ProjectChange {
  path: string;
  status: 'added' | 'modified' | 'deleted';
  binary: boolean;
}

export interface ProjectDiff extends ProjectChange {
  patch?: string;
  truncated?: boolean;
}

interface FileVersion {
  data?: Uint8Array;
  blob?: GitTreeEntry;
}

const EMPTY_TREE = createHash('sha1').update('tree 0\0').digest('hex');
const isRegular = (blob: GitTreeEntry) => blob.type === 'blob' && (blob.mode === '100644' || blob.mode === '100755');
const binaryPath = (path: string) => /^(?:assets\/models\/|electrical\/schematic\/pictures\/)|\.(?:png|jpe?g|webp|gif|ico|pdf|zip|exe|dll|bin|onnx|stl)$/i.test(path);
const binaryData = (bytes: Uint8Array) => bytes.includes(0) || !isUtf8(bytes);

function contentMatches(blob: GitTreeEntry, bytes: Uint8Array): boolean {
  if (!isRegular(blob) || blob.size !== bytes.byteLength) return false;
  return blob.hash === createHash('sha1').update(`blob ${bytes.byteLength}\0`).update(bytes).digest('hex');
}

function change(path: string, before: FileVersion | undefined, after: FileVersion | undefined): ProjectChange {
  const binary = binaryPath(path) || [before, after].some((version) =>
    Boolean((version?.blob && !isRegular(version.blob)) || (version?.data && binaryData(version.data))),
  );
  return { path, status: before ? (after ? 'modified' : 'deleted') : 'added', binary };
}

function allPaths(before: Iterable<string>, after: Iterable<string>): string[] {
  return [...new Set([...before, ...after])].sort();
}

const fromGit = (blob?: GitTreeEntry): FileVersion | undefined => blob ? { blob } : undefined;
const fromLive = (data?: Uint8Array): FileVersion | undefined => data ? { data } : undefined;

function same(before?: GitTreeEntry, after?: GitTreeEntry): boolean {
  return before?.hash === after?.hash && before?.mode === after?.mode;
}

/** Git supplies binary detection for committed files without a child process per changed path. */
async function committedBinaries(repo: string, head: string, parent?: string, directory?: string): Promise<Set<string>> {
  const bases = parent ? [gitObjectId(parent)] : [];
  const output = await runGitBytes([
    'diff-tree', '--root', '--no-commit-id', '--no-renames', '--no-ext-diff', '--no-textconv', '--numstat', '-r', '-z',
    ...bases, gitObjectId(head), '--', ...(directory ? [directory] : []),
  ], repo, 8 * 1024 * 1024);
  return new Set(output.toString('utf8').split('\0').filter((line) => line.startsWith('-\t-\t')).map((line) => line.slice(4)));
}

async function preview(repo: string, file: ProjectChange, before?: FileVersion, after?: FileVersion): Promise<ProjectDiff> {
  if (file.binary) return file;
  if ([before, after].some((version) => (version?.data?.byteLength ?? version?.blob?.size ?? 0) > MAX_DIFF_FILE)) {
    return { ...file, truncated: true };
  }
  const read = async (version?: FileVersion) => version?.data ?? (version?.blob && await readGitBlob(repo, version.blob, MAX_DIFF_FILE));
  const [oldBytes, newBytes] = await Promise.all([read(before), read(after)]);
  if ((oldBytes && binaryData(oldBytes)) || (newBytes && binaryData(newBytes))) return { ...file, binary: true };
  const { patch, truncated } = await gitPatch(repo, file.path, oldBytes, newBytes);
  const oldMode = before?.blob?.mode;
  const newMode = after?.blob?.mode;
  const modeChange = oldMode && newMode && oldMode !== newMode ? `old mode ${oldMode}\nnew mode ${newMode}\n` : '';
  return { ...file, patch: modeChange + patch, ...(truncated ? { truncated } : {}) };
}

export class ProjectChanges {
  private baseBinaries?: { repo: string; head: string; directory?: string; paths: Promise<Set<string>> };
  private liveBase?: { repo: string; head: string; data: Promise<{ tree: Map<string, GitTreeEntry>; owned: Set<string> }> };

  async list(repo: string, head: string | undefined, snapshot: ReadonlyMap<string, Uint8Array>, directory?: string): Promise<ProjectChange[]> {
    const { tree, owned } = await this.baseOf(repo, head);
    const files: ProjectChange[] = [];
    for (const path of allPaths(owned, snapshot.keys())) {
      if (directory && !path.startsWith(directory)) continue;
      const previous = tree.get(path);
      const current = snapshot.get(path);
      if (!previous && !current) continue;
      if (previous && current && contentMatches(previous, current)) continue;
      files.push(change(path, fromGit(previous), fromLive(current)));
    }
    if (head && files.some((file) => !file.binary && file.status !== 'added')) {
      const binaries = await this.binariesAt(repo, head, directory);
      for (const file of files) file.binary ||= file.status !== 'added' && binaries.has(file.path);
    }
    return files;
  }

  async diff(repo: string, head: string | undefined, snapshot: ReadonlyMap<string, Uint8Array>, path: string): Promise<ProjectDiff> {
    path = checkPath(path);
    const { tree, owned } = await this.baseOf(repo, head);
    const current = snapshot.get(path);
    const previous = (current || owned.has(path)) ? tree.get(path) : undefined;
    if ((!previous && !current) || (previous && current && contentMatches(previous, current))) {
      throw new Error('This file has no changes in the selected comparison.');
    }
    const before = fromGit(previous), after = fromLive(current);
    return preview(repo, change(path, before, after), before, after);
  }

  async between(repo: string, head: string, directory?: string): Promise<ProjectChange[]> {
    const base = await firstGitParent(repo, head);
    const [before, after, binaries] = await Promise.all([
      listGitTree(repo, base), listGitTree(repo, head), committedBinaries(repo, head, base, directory),
    ]);
    const files: ProjectChange[] = [];
    for (const path of allPaths(before.keys(), after.keys())) {
      if (directory && !path.startsWith(directory)) continue;
      const previous = before.get(path);
      const current = after.get(path);
      if (same(previous, current)) continue;
      const file = change(path, fromGit(previous), fromGit(current));
      files.push({ ...file, binary: file.binary || binaries.has(path) });
    }
    return files;
  }

  async historicalDiff(repo: string, head: string, path: string, parent?: string): Promise<ProjectDiff> {
    path = checkPath(path);
    const base = parent ?? await firstGitParent(repo, head);
    const [beforeTree, afterTree] = await Promise.all([listGitTree(repo, base), listGitTree(repo, head)]);
    const previous = beforeTree.get(path);
    const current = afterTree.get(path);
    if (same(previous, current)) throw new Error('This file has no changes in the selected comparison.');
    const before = fromGit(previous), after = fromGit(current);
    return preview(repo, change(path, before, after), before, after);
  }

  private async baseOf(repo: string, head?: string) {
    if (!head) return { tree: new Map<string, GitTreeEntry>(), owned: new Set<string>() };
    if (this.liveBase?.repo !== repo || this.liveBase.head !== head) {
      const data = listGitTree(repo, head).then(async (tree) => ({ tree, owned: await packageTreePaths(repo, head, tree) })).catch((error: unknown) => {
        if (this.liveBase?.data === data) this.liveBase = undefined;
        throw error;
      });
      this.liveBase = { repo, head, data };
    }
    return this.liveBase.data;
  }

  private binariesAt(repo: string, head: string, directory?: string): Promise<Set<string>> {
    if (this.baseBinaries?.repo !== repo || this.baseBinaries.head !== head || this.baseBinaries.directory !== directory) {
      const paths = committedBinaries(repo, head, EMPTY_TREE, directory).catch((error: unknown) => {
        if (this.baseBinaries?.paths === paths) this.baseBinaries = undefined;
        throw error;
      });
      this.baseBinaries = { repo, head, directory, paths };
    }
    return this.baseBinaries.paths;
  }
}
