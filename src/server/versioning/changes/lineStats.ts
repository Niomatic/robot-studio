import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runGitBytes } from '../GitRepository';
import { MAX_DIFF_FILE } from './gitPatch';
import { gitObjectId, readGitBlobs, type GitTreeEntry } from './gitTree';

/** Lines added and removed in one text file; null for a file Git counts as binary. */
export interface LineStat {
  added: number;
  deleted: number;
}

const NUMSTAT = /^(\d+|-)\t(\d+|-)\t(.*)$/s;

/** `--numstat -z` rows: "added\tdeleted\tpath", or an empty path followed by the old and new paths. */
function parseNumstat(output: Buffer, name: (path: string) => string | undefined): Map<string, LineStat | null> {
  const stats = new Map<string, LineStat | null>();
  const tokens = output.toString('utf8').split('\0');
  for (let i = 0; i < tokens.length; i++) {
    const match = NUMSTAT.exec(tokens[i]);
    if (!match) continue;
    let path = match[3];
    if (!path) {
      path = tokens[i + 2] === '/dev/null' ? tokens[i + 1] : tokens[i + 2];
      i += 2;
    }
    const key = name(path);
    if (key !== undefined) stats.set(key, match[1] === '-' ? null : { added: Number(match[1]), deleted: Number(match[2]) });
  }
  return stats;
}

/** Changed lines of every file a commit changes against `parent` (its first parent, or the empty tree). */
export async function committedNumstat(repo: string, head: string, parent?: string, directory?: string): Promise<Map<string, LineStat | null>> {
  const bases = parent ? [gitObjectId(parent)] : [];
  const output = await runGitBytes([
    'diff-tree', '--root', '--no-commit-id', '--no-renames', '--no-ext-diff', '--no-textconv', '--numstat', '-r', '-z',
    ...bases, gitObjectId(head), '--', ...(directory ? [directory] : []),
  ], repo, 8 * 1024 * 1024);
  return parseNumstat(output, (path) => path);
}

/**
 * Changed lines of the live package's text files against their committed bytes, through one `git diff --no-index` over
 * two scratch folders — one Git process however many files changed. Files over the diff limit are left out.
 */
export async function workingNumstat(
  repo: string, files: readonly { path: string; before?: GitTreeEntry; after?: Uint8Array }[],
): Promise<Map<string, LineStat>> {
  const counted = files.filter(({ before, after }) => (before?.size ?? 0) <= MAX_DIFF_FILE && (after?.byteLength ?? 0) <= MAX_DIFF_FILE);
  const stats = new Map<string, LineStat>();
  if (!counted.length) return stats;
  const temp = await mkdtemp(join(tmpdir(), 'rs-git-lines-'));
  try {
    const [oldDir, newDir] = [join(temp, 'a'), join(temp, 'b')];
    await Promise.all([mkdir(oldDir), mkdir(newDir)]);
    const previous = counted.filter(({ before }) => before);
    const blobs = await readGitBlobs(repo, previous.map(({ before }) => before!));
    // Files are named by their place in the list: package paths never reach the file system here.
    await Promise.all([
      ...previous.map((file, index) => writeFile(join(oldDir, String(counted.indexOf(file))), blobs[index])),
      ...counted.flatMap((file, index) => (file.after ? [writeFile(join(newDir, String(index)), file.after)] : [])),
    ]);
    let output: Buffer;
    try {
      output = await runGitBytes(['diff', '--no-index', '--no-renames', '--no-ext-diff', '--no-textconv', '--numstat', '-z', '--', oldDir, newDir], repo, 1024 * 1024);
    } catch (error) {
      const result = error as { code?: number; stdout?: Buffer };
      if (result.code !== 1 || !Buffer.isBuffer(result.stdout)) throw error;
      output = result.stdout;
    }
    const counts = parseNumstat(output, (path) => counted[Number(path.split(/[\\/]/).at(-1))]?.path);
    for (const [path, stat] of counts) if (stat) stats.set(path, stat);
    return stats;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
