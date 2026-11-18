import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { ARCHIVE_EXTENSION, MANIFEST_NAME, OLD_ARCHIVE_SUFFIX, OLD_MANIFEST_NAME, checkPath, isManifest } from '@core/package';
import { unzip } from './archive';

export interface Located {
  /** The project folder. */
  dir: string;
  /** A project from before packages (one JSON document): to be saved into `dir`, which does not hold one yet. */
  legacy?: unknown;
  /** `dir` was just unpacked from an archive: it goes again when it turns out not to hold a project. */
  unpacked?: boolean;
}

const MANIFESTS = [MANIFEST_NAME, OLD_MANIFEST_NAME];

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

/** The manifest a folder has — project.rsproj, or project.robotstudio in a package written before — or null. */
export function manifestIn(dir: string): string | null {
  const name = MANIFESTS.find((n) => existsSync(join(dir, n)));
  return name ? join(dir, name) : null;
}

/** A project's file as it is now: a manifest named by either of its names is the one its folder has. Anything else as given. */
export function projectFile(path: string): string {
  return MANIFESTS.includes(basename(path)) ? (manifestIn(dirname(path)) ?? path) : path;
}

/** Whether a file is a zip archive, by its first bytes ("PK" and a local or an end record). */
function isArchive(path: string): boolean {
  const head = Buffer.alloc(4);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, head, 0, 4, 0);
  } finally {
    closeSync(fd);
  }
  return head.readUInt32LE(0) === 0x04034b50 || head.readUInt32LE(0) === 0x06054b50;
}

/** The name an exported project's folder takes: the archive's, without its extension. */
function titleOf(archive: string): string {
  const name = basename(archive);
  return name.toLowerCase().endsWith(OLD_ARCHIVE_SUFFIX) ? name.slice(0, -OLD_ARCHIVE_SUFFIX.length) : basename(name, extname(name));
}

/** Unpacks an exported project into a new folder of `projectsDir` and returns that folder. */
function extract(archive: string, projectsDir: string): string {
  const files = unzip(readFileSync(archive));
  const names = Object.keys(files);
  // The manifest is at the top, or the archive's only top entry is the project folder (what Explorer's "Compressed folder" makes).
  const top = names[0]?.split('/')[0];
  const inFolder = top && names.every((n) => n.startsWith(`${top}/`)) && MANIFESTS.some((m) => `${top}/${m}` in files);
  const prefix = MANIFESTS.some((m) => m in files) ? '' : inFolder ? `${top}/` : null;
  if (prefix === null) throw new Error(`${basename(archive)} is not an exported Robot Studio project: it has no ${MANIFEST_NAME}.`);
  const paths = names.map((name) => checkPath(name.slice(prefix.length)));

  const dir = newFolder(projectsDir, titleOf(archive));
  names.forEach((name, i) => {
    const file = join(dir, paths[i]);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, files[name]);
  });
  return dir;
}

/**
 * Finds the project a path names, by what the file holds rather than by its name: an
 * exported project (a .robotstudio file, a zip inside — unpacked into `projectsDir`), the
 * manifest of a project folder (project.rsproj), the folder itself, or a file from before
 * packages (converted beside itself).
 */
export function locateProject(path: string, projectsDir: string): Located {
  if (!existsSync(path)) throw new Error(`Not found: ${path}`);
  if (statSync(path).isDirectory()) return { dir: path };
  const name = basename(path);
  if (isArchive(path)) return { dir: extract(path, projectsDir), unpacked: true };

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error(`${name} is not a Robot Studio project. Open a project's ${MANIFEST_NAME}, or an exported ${ARCHIVE_EXTENSION} file.`);
  }
  if (isManifest(raw)) {
    if (!MANIFESTS.includes(name)) throw new Error(`${name} is a project's file under another name: in its folder it has to be called ${MANIFEST_NAME}.`);
    return { dir: dirname(path) };
  }
  // A project from before packages: converted beside the old file, under its name; a folder of that name that is something else is left alone.
  const beside = join(dirname(path), basename(path, extname(path)));
  const dir = existsSync(beside) && !manifestIn(beside) ? `${beside}-project` : beside;
  return manifestIn(dir) ? { dir } : { dir, legacy: raw };
}
