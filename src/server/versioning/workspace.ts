import { randomUUID } from 'node:crypto';
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MANIFEST_NAME, readManifest, unpackProject } from '@core/package';
import { normalizeProject } from '@core/project';
import { readPackageFile, validatePackagePaths } from '../package/snapshot';
import { listGitTree, readGitBlob } from './changes/ProjectChanges';
import { runGitBytes } from './GitRepository';

const MAX_PACKAGE_BYTES = 320 * 1024 * 1024;
type Files = ReadonlyMap<string, Uint8Array>;

const same = (a: Uint8Array | undefined | null, b: Uint8Array) => !!a && Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(b);

/** Read only manifest-owned regular blobs. No Git checkout, filters or executable files run here. */
export async function readRevision(repo: string, commit: string) {
  const tree = await listGitTree(repo, commit);
  const entry = (path: string) => {
    const blob = tree.get(path);
    if (!blob || blob.type !== 'blob' || !['100644', '100755'].includes(blob.mode) || blob.size === null) {
      throw new Error(`The Git revision needs a regular project file at "${path}".`);
    }
    return blob;
  };
  const manifestBytes = await readGitBlob(repo, entry(MANIFEST_NAME), 2 * 1024 * 1024);
  const manifest = readManifest(manifestBytes.toString('utf8'));
  const paths = manifest.files.map(({ path }) => path);
  validatePackagePaths([MANIFEST_NAME, ...paths]);
  const entries = paths.map((path) => ({ path, ...entry(path) }));
  const total = entries.reduce((bytes, blob) => bytes + blob.size!, manifestBytes.length);
  if (total > MAX_PACKAGE_BYTES) throw new Error('The Git revision exceeds the 320 MB project import limit.');
  const files = new Map<string, Uint8Array>([[MANIFEST_NAME, manifestBytes]]);
  if (entries.length) {
    const stream = await runGitBytes(['cat-file', '--batch'], repo, total + entries.length * 96, entries.map(({ hash }) => hash + '\n').join(''));
    let offset = 0;
    for (const { path, hash, size } of entries) {
      const newline = stream.indexOf(10, offset);
      const end = newline + 1 + size!;
      if (newline < 0 || stream.subarray(offset, newline).toString('ascii') !== `${hash} blob ${size}` || stream[end] !== 10) {
        throw new Error(`Git did not return the complete file "${path}".`);
      }
      const bytes = stream.subarray(newline + 1, end);
      if (bytes.byteLength < 1024 && bytes.toString('utf8').startsWith('version https://git-lfs.github.com/spec/v1\n')) {
        throw new Error(`"${path}" is a Git LFS pointer. This project needs the actual file to open.`);
      }
      files.set(path, bytes);
      offset = end + 1;
    }
  }
  const bytes = (path: string) => Buffer.from(files.get(path)!);
  const { project } = unpackProject(manifest, (path) => bytes(path).toString('utf8'), bytes);
  return { files, project: normalizeProject(project) };
}

function replaceFile(path: string, bytes: Uint8Array): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = join(dirname(path), `.rs-version-${randomUUID()}.tmp`);
  try {
    writeFileSync(tmp, bytes, { flag: 'wx' });
    renameSync(tmp, path);
  } finally {
    rmSync(tmp, { force: true });
  }
}

/** Apply a validated package manifest last, restoring the previous bytes if a write or activation fails. */
export function installVersion<T>(folder: string, files: Files, activate: () => T, previous?: Files): T {
  const paths = new Set([...(previous?.keys() ?? []), ...files.keys()]);
  validatePackagePaths(paths);
  paths.delete(MANIFEST_NAME);
  paths.add(MANIFEST_NAME);
  const draft = [...paths].map((path) => [path, files.get(path)] as const);
  const replacements = draft.flatMap(([path, next]) => {
    const before = readPackageFile(folder, path);
    const expected = previous?.get(path);
    if (before && next && same(before, next)) return [];
    if (before ? !expected || !same(before, expected) : expected !== undefined) {
      throw new Error(`"${path}" changed on disk or already exists outside this version. Open the revision as a copy instead.`);
    }
    return [{ path: join(folder, path), before, next }];
  });
  const applied: typeof replacements = [];
  try {
    for (const change of replacements) {
      if (change.next) replaceFile(change.path, change.next);
      else rmSync(change.path);
      applied.push(change);
    }
    return activate();
  } catch (error) {
    for (const change of applied.reverse()) {
      if (change.before) replaceFile(change.path, change.before);
      else rmSync(change.path, { force: true });
    }
    throw error;
  }
}
