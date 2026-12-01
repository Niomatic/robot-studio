import { MANIFEST_NAME, readManifest } from '@core/package';
import { runGitBytes } from '../GitRepository';

export interface GitTreeEntry {
  mode: string;
  type: 'blob' | 'commit';
  hash: string;
  size: number | null;
}

const OBJECT_ID = /^[a-f0-9]{40}$/i;
const utf8 = new TextDecoder('utf-8', { fatal: true });

export function gitObjectId(id: string): string {
  if (!OBJECT_ID.test(id)) throw new Error('Expected a full Git commit or object ID.');
  return id.toLowerCase();
}

/** Read the raw tree, so neither Git's path quoting nor platform filename rules change its keys. */
export async function listGitTree(repo: string, commit?: string): Promise<Map<string, GitTreeEntry>> {
  const entries = new Map<string, GitTreeEntry>();
  if (!commit) return entries;
  const output = await runGitBytes(['ls-tree', '-rlz', `${gitObjectId(commit)}^{commit}`], repo, 8 * 1024 * 1024);
  for (const row of utf8.decode(output).split('\0')) {
    if (!row) continue;
    const separator = row.indexOf('\t');
    const match = /^(\d{6}) (blob|commit) ([a-f0-9]{40}) +(-|\d+)$/.exec(row.slice(0, separator));
    const path = row.slice(separator + 1);
    if (!match || !path || entries.has(path)) throw new Error('Git returned an invalid project tree.');
    const [, mode, type, hash, length] = match;
    const size = length === '-' ? null : Number(length);
    if (size !== null && !Number.isSafeInteger(size)) throw new Error('The Git project tree contains an invalid file size.');
    entries.set(path, { mode, type: type === 'blob' ? 'blob' : 'commit', hash, size });
  }
  return entries;
}

export async function readGitBlob(repo: string, entry: GitTreeEntry, maxBytes: number): Promise<Buffer> {
  if (entry.type !== 'blob' || entry.size === null || entry.size > maxBytes) {
    throw new Error('The Git file does not fit the read limit.');
  }
  const bytes = await runGitBytes(['cat-file', 'blob', gitObjectId(entry.hash)], repo, Math.max(1, entry.size));
  if (bytes.length !== entry.size) throw new Error('Git returned an incomplete project file.');
  return bytes;
}

/** Several blobs through one `cat-file --batch`, in the order asked. */
export async function readGitBlobs(repo: string, entries: readonly GitTreeEntry[]): Promise<Buffer[]> {
  if (!entries.length) return [];
  const total = entries.reduce((sum, entry) => sum + (entry.size ?? 0) + 64, 0);
  const output = await runGitBytes(['cat-file', '--batch'], repo, total + 1024, entries.map((entry) => gitObjectId(entry.hash)).join('\n') + '\n');
  const blobs: Buffer[] = [];
  let at = 0;
  for (const entry of entries) {
    const end = output.indexOf(0x0a, at);
    const [hash, type, size] = output.subarray(at, end).toString('utf8').split(' ');
    if (hash !== entry.hash.toLowerCase() || type !== 'blob' || Number(size) !== entry.size) throw new Error('Git returned an incomplete project file.');
    blobs.push(output.subarray(end + 1, end + 1 + entry.size!));
    at = end + 2 + entry.size!;
  }
  return blobs;
}

/** A Git branch can also contain files maintained outside the project. */
export async function packageTreePaths(repo: string, head: string, tree?: ReadonlyMap<string, GitTreeEntry>): Promise<Set<string>> {
  const entry = (tree ?? await listGitTree(repo, head)).get(MANIFEST_NAME);
  if (!entry) return new Set();
  if (entry.mode !== '100644' && entry.mode !== '100755') throw new Error('The Git project manifest must be a regular file.');
  const bytes = await readGitBlob(repo, entry, 8 * 1024 * 1024);
  const manifest = readManifest(utf8.decode(bytes));
  return new Set([MANIFEST_NAME, ...manifest.files.map(({ path }) => path)]);
}

export async function firstGitParent(repo: string, commit: string): Promise<string | undefined> {
  const parents = await runGitBytes(['rev-list', '--parents', '--max-count=1', gitObjectId(commit)], repo);
  const [, firstParent] = parents.toString('utf8').trim().split(' ');
  return firstParent;
}
