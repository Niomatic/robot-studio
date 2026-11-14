import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { ARCHIVE_SUFFIX, MANIFEST_NAME, checkPath } from '@core/package';
import { unzip } from './archive';

export interface Located {
  /** The project folder. */
  dir: string;
  /** A project from before packages (one JSON document): to be saved into `dir`, which does not hold one yet. */
  legacy?: unknown;
  /** `dir` was just unpacked from an archive: it goes again when it turns out not to hold a project. */
  unpacked?: boolean;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';
export const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

/** A folder for a new project in `parent`: named after it, with the time added when that name is taken. */
export function newFolder(parent: string, name: string): string {
  const plain = join(parent, slug(name));
  if (!existsSync(plain)) return plain;
  for (let n = 1; ; n++) {
    const dir = `${plain}-${stamp()}${n > 1 ? `-${n}` : ''}`;
    if (!existsSync(dir)) return dir;
  }
}

/** Unpacks an exported project into a new folder of `projectsDir` and returns that folder. */
function extract(archive: string, projectsDir: string): string {
  const files = unzip(readFileSync(archive));
  const names = Object.keys(files);
  // The manifest is at the top, or the archive's only top entry is the project folder (what Explorer's "Compressed folder" makes).
  const top = names[0]?.split('/')[0];
  const prefix = MANIFEST_NAME in files ? '' : top && names.every((n) => n.startsWith(`${top}/`)) && `${top}/${MANIFEST_NAME}` in files ? `${top}/` : null;
  if (prefix === null) throw new Error(`This archive is not an exported Robot Studio project: it has no ${MANIFEST_NAME}.`);
  const paths = names.map((name) => checkPath(name.slice(prefix.length)));

  const title = basename(archive).toLowerCase().endsWith(ARCHIVE_SUFFIX) ? basename(archive).slice(0, -ARCHIVE_SUFFIX.length) : basename(archive, extname(archive));
  const dir = newFolder(projectsDir, title);
  names.forEach((name, i) => {
    const file = join(dir, paths[i]);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, files[name]);
  });
  return dir;
}

/**
 * Finds the project a path names: its manifest, its folder, an exported archive (which is
 * unpacked into `projectsDir`), or a file from before packages.
 */
export function locateProject(path: string, projectsDir: string): Located {
  if (!existsSync(path)) throw new Error(`Not found: ${path}`);
  if (statSync(path).isDirectory()) return { dir: path };
  const name = basename(path);
  if (name === MANIFEST_NAME) return { dir: dirname(path) };
  if (name.toLowerCase().endsWith('.zip')) return { dir: extract(path, projectsDir), unpacked: true };

  let legacy: unknown;
  try {
    legacy = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error(`${name} is not a Robot Studio project. Open a ${MANIFEST_NAME} file, or an exported ${ARCHIVE_SUFFIX} archive.`);
  }
  // Converted beside the old file, under its name; a folder of that name that is something else is left alone.
  const beside = join(dirname(path), basename(path, extname(path)));
  const dir = existsSync(beside) && !existsSync(join(beside, MANIFEST_NAME)) ? `${beside}-project` : beside;
  return existsSync(join(dir, MANIFEST_NAME)) ? { dir } : { dir, legacy };
}
