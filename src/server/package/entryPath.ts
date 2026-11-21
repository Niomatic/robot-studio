import { lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { checkPath } from '@core/package';

export type PackageEntryKind = 'file' | 'folder';

/** Resolve a package entry without following links inside the project folder. */
export function packageEntryOnDisk(root: string, path: string, kind: PackageEntryKind): string | null {
  const segments = kind === 'folder' && path === '' ? [] : checkPath(path).split('/');
  let entry = root;
  for (const [index, segment] of ['', ...segments].entries()) {
    entry = join(entry, segment);
    const info = lstatSync(entry, { throwIfNoEntry: false });
    if (!info) return null;
    const regular = kind === 'file' && index === segments.length ? info.isFile() : info.isDirectory();
    if (info.isSymbolicLink() || !regular) throw new Error(`Cannot access "${path}" through a symbolic link or a non-regular entry.`);
  }

  const realEntry = realpathSync.native(entry);
  const within = relative(realpathSync.native(root), realEntry);
  if ((!within && segments.length) || isAbsolute(within) || within === '..' || within.startsWith(`..${sep}`)) {
    throw new Error(`Cannot access "${path}" outside its package folder.`);
  }
  return realEntry;
}
