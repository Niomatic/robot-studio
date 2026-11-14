import { realpathSync, statSync } from 'node:fs';
import { basename, isAbsolute, relative, sep } from 'node:path';

/** Downloads may read only files actually contained in this studio's export directory. */
export function exportDownloadFile(exportsDir: string, input: unknown) {
  if (typeof input !== 'string' || !isAbsolute(input)) throw new Error('Choose a generated export file.');
  const root = realpathSync(exportsDir), path = realpathSync(input), within = relative(root, path);
  if (!within || within === '..' || within.startsWith(`..${sep}`) || isAbsolute(within)) throw new Error('The file is outside Robot Studio exports.');
  const stat = statSync(path);
  if (!stat.isFile() || stat.size > 256 * 1024 * 1024) throw new Error('The export must be a file of at most 256 MiB.');
  return { path, name: basename(path), bytes: stat.size };
}
