/**
 * The project package (docs/project-format.md): a project as a folder of files with one
 * manifest that names them all. This file is the vocabulary of that standard.
 */

export const PACKAGE_FORMAT = 'robot-studio-package/1';
/** The manifest — the project's file: a folder is a project when it has this file at its root. */
export const MANIFEST_NAME = 'project.rsproj';
/** The manifest's name in packages written before 2026-11-18: such a folder still opens, and its manifest takes the new name when it is next saved. */
export const OLD_MANIFEST_NAME = 'project.robotstudio';
/** An exported project: the whole package as one file, a plain zip inside. Readers tell it from a manifest by its content. */
export const ARCHIVE_EXTENSION = '.robotstudio';
/** What an exported project was called before 2026-11-18; such an archive still opens. */
export const OLD_ARCHIVE_SUFFIX = '.robotstudio.zip';

/** How a reader takes a file in. */
export type Holds = 'project' | 'parts' | 'motion' | 'module' | 'guide' | 'code' | 'asset' | 'image' | 'file';

export interface PackageEntry {
  /** From the project folder: forward slashes, never absolute, never upwards. */
  path: string;
  holds: Holds;
  /** What it is, for people: decides its icon and its preview. */
  kind: string;
  title: string;
  /** One line about what is in it. */
  summary?: string;
  /** The module or motion it holds; for a picture, whose it is ("part:U1", "board:PCB1", "group:modules", "extension:remote"); for a file of an extension, that extension. */
  id?: string;
  /** A module: defined in this project, or the project's copy of a standard part. */
  scope?: 'project' | 'library';
  /** A source file: the controller it belongs to and its path within that controller. */
  controller?: string;
  file?: string;
}

export interface Manifest {
  format: string;
  /** The version of the project data inside the files. */
  schema: string;
  generator: string;
  project: { id: string; name: string; description: string; createdAt: string; updatedAt: string };
  files: PackageEntry[];
  /** Project values that have no file of their own. */
  settings?: Record<string, unknown>;
}

/** A project as the files of its package. Assets are named by the manifest; whoever stores the package has their bytes. */
export interface Package {
  manifest: Manifest;
  /** Every text file by path, the manifest excepted. */
  texts: Record<string, string>;
  /** The binary files the project itself holds (its pictures), by path. */
  binaries: Record<string, Uint8Array>;
}

/** The package as the Project place lists it: where it is, and every file with its size. */
export interface PackageListing {
  folder: string;
  files: (PackageEntry & { bytes: number })[];
}

const WINDOWS_DEVICES = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/** A path of the package, or an error: nothing a manifest or an archive names may leave the project folder. */
export function checkPath(path: unknown): string {
  const ok =
    typeof path === 'string' &&
    path.length > 0 &&
    path.length <= 240 &&
    !/[\\<>:"|?*\x00-\x1f]/.test(path) && // a backslash, a drive or a stream (":"), and what no file system takes
    path.split('/').every((s) => s !== '' && s !== '.' && s !== '..' && !s.endsWith('.') && !s.endsWith(' '));
  if (!ok) throw new Error(`"${String(path)}" is not a path inside the project folder.`);
  return path as string;
}

/** An id as a file or folder name. Readers take the id from the manifest, so the name only has to be writable. */
export const fileName = (id: string): string => {
  const clean = id.replace(/[^A-Za-z0-9._-]/g, '_').replace(/[. ]+$/, '') || '_';
  return WINDOWS_DEVICES.test(clean.split('.')[0]) ? `_${clean}` : clean;
};

const plain = (v: unknown): boolean => v === null || typeof v !== 'object';

function write(v: unknown, indent: string): string {
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    if (v.every(plain)) return `[${v.map((x) => JSON.stringify(x) ?? 'null').join(', ')}]`;
    const inner = `${indent}  `;
    return `[\n${v.map((x) => inner + write(x, inner)).join(',\n')}\n${indent}]`;
  }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v).filter((k) => (v as Record<string, unknown>)[k] !== undefined);
    if (!keys.length) return '{}';
    const inner = `${indent}  `;
    return `{\n${keys.map((k) => `${inner}${JSON.stringify(k)}: ${write((v as Record<string, unknown>)[k], inner)}`).join(',\n')}\n${indent}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** JSON as the package writes it: two spaces, a list of plain values on one line, a final newline. */
export const toJson = (value: unknown): string => `${write(value, '')}\n`;
