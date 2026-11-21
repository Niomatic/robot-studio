import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { checkPath, MANIFEST_NAME, readManifest, toJson, type Package } from '@core/package';
import { packageEntryOnDisk } from './entryPath';

const WINDOWS_DEVICE = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;
const GIT_DIRECTORY = /^(\.git|git~\d+)$/i;

/** Every segment must be safe and unambiguous on Windows as well as on case-sensitive disks. */
function registerPath(path: string, paths: Map<string, { name: string; file: boolean }>): void {
  const segments = checkPath(path).split('/');
  if (segments[0].toLowerCase() === '.robotstudio' || segments.some((segment) =>
    GIT_DIRECTORY.test(segment) || WINDOWS_DEVICE.test(segment.split('.')[0].trimEnd()),
  )) throw new Error(`Cannot version the reserved package path "${path}".`);

  let name = '';
  for (const [index, segment] of segments.entries()) {
    name = name ? `${name}/${segment}` : segment;
    const key = name.toLowerCase();
    const previous = paths.get(key);
    const file = index === segments.length - 1;
    if (previous && (previous.name !== name || previous.file || file)) throw new Error(`Conflicting package paths "${previous.name}" and "${path}".`);
    paths.set(key, { name, file });
  }
}

export function validatePackagePaths(files: Iterable<string>): void {
  const paths = new Map<string, { name: string; file: boolean }>();
  for (const path of files) registerPath(path, paths);
}

/** Read only regular files below their source root. A broken link is an error, even for legacy assets. */
export function readPackageFile(root: string, path: string): Uint8Array | null {
  const file = packageEntryOnDisk(root, path, 'file');
  return file ? readFileSync(file) : null;
}

/** Read exact saved bytes from a live package or a validated revision folder. */
export function readSavedPackage(folder: string, directory?: string): ReadonlyMap<string, Uint8Array> {
  const manifest = readPackageFile(folder, MANIFEST_NAME);
  if (!manifest) throw new Error('The saved project manifest is missing.');
  const entries = readManifest(Buffer.from(manifest).toString('utf8')).files;
  validatePackagePaths([MANIFEST_NAME, ...entries.map((entry) => entry.path)]);
  const files = new Map<string, Uint8Array>();
  if (!directory) files.set(MANIFEST_NAME, manifest);
  for (const { path } of entries) {
    if (directory && !path.startsWith(directory)) continue;
    const bytes = readPackageFile(folder, path);
    if (!bytes) throw new Error(`The saved project file "${path}" is missing.`);
    files.set(path, bytes);
  }
  return files;
}

/** Copy manifest-owned bytes without reading stale autosave texts or including unrelated files on disk. */
export function capturePackageSnapshot(pkg: Package, folder: string, legacyAssets: string, directory?: string): ReadonlyMap<string, Uint8Array> {
  const paths = new Map<string, { name: string; file: boolean }>();
  registerPath(MANIFEST_NAME, paths);
  const files = new Map<string, Uint8Array>();
  if (!directory) files.set(MANIFEST_NAME, Buffer.from(toJson(pkg.manifest)));

  for (const { path, holds } of pkg.manifest.files) {
    registerPath(path, paths);
    if (directory && !path.startsWith(directory)) continue;
    let bytes: Uint8Array | null = null;
    if (Object.hasOwn(pkg.texts, path)) bytes = Buffer.from(pkg.texts[path]);
    else if (Object.hasOwn(pkg.binaries, path)) bytes = Buffer.from(pkg.binaries[path]);
    else if (holds === 'file' || holds === 'asset') {
      bytes = readPackageFile(folder, path);
      if (!bytes && holds === 'asset') bytes = readPackageFile(legacyAssets, basename(path));
    }
    if (!bytes) throw new Error(`Cannot version the project because "${path}" is missing.`);
    files.set(path, bytes);
  }
  return files;
}
