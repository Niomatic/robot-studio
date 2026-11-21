import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runGitBytes } from '../GitRepository';

export const MAX_DIFF_FILE = 2 * 1024 * 1024;
const MAX_PATCH_BYTES = 256 * 1024;

export async function gitPatch(repo: string, path: string, before?: Uint8Array, after?: Uint8Array): Promise<{ patch: string; truncated?: boolean }> {
  const temp = await mkdtemp(join(tmpdir(), 'rs-git-diff-'));
  try {
    const oldFile = before ? join(temp, 'before') : '/dev/null';
    const newFile = after ? join(temp, 'after') : '/dev/null';
    await Promise.all([
      before && writeFile(oldFile, before),
      after && writeFile(newFile, after),
    ]);
    let output: Buffer;
    let truncated = false;
    try {
      output = await runGitBytes(['diff', '--no-index', '--no-color', '--no-ext-diff', '--no-textconv', '--', oldFile, newFile], repo, MAX_PATCH_BYTES);
    } catch (error) {
      const result = error as { code?: number | string; stdout?: Buffer };
      if (!Buffer.isBuffer(result.stdout) || (result.code !== 1 && result.code !== 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')) throw error;
      output = result.stdout;
      truncated = result.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER';
    }

    const text = output.toString('utf8');
    const hunkStart = text.indexOf('\n@@ ');
    const hunkEnd = truncated ? text.lastIndexOf('\n') + 1 : text.length;
    const hunks = hunkStart >= 0 ? text.slice(hunkStart + 1, hunkEnd) : '';
    const from = before ? `a/${path}` : '/dev/null';
    const to = after ? `b/${path}` : '/dev/null';
    return { patch: `--- ${from}\n+++ ${to}\n${hunks}`, ...(truncated ? { truncated } : {}) };
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
