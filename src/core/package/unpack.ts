import { projectCoverDataUrl } from '../projectCover';
import { schematicImageDataUrl } from '../schematicAppearanceImage';
import { PROJECT_FORMAT } from '../types';
import { MANIFEST_NAME, PACKAGE_FORMAT, checkPath, type Manifest, type PackageEntry } from './format';
import { unpackModuleGuides } from './guides';

export interface Unpacked {
  /** The project as it was stored: still to be validated (normalizeProject). */
  project: Record<string, unknown>;
  /** The package's copies of the standard parts it uses: still to be validated (normalizeModule). */
  library: unknown[];
  /** Paths of the assets the manifest names. */
  assets: string[];
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Whether parsed JSON is a package's manifest (of any version), and not a project from before packages. */
export const isManifest = (raw: unknown): boolean => isObject(raw) && typeof raw.format === 'string' && raw.format.startsWith('robot-studio-package/');

/** The manifest as parsed JSON, checked to be one this reader knows. Every path in it is inside the folder. */
export function readManifest(text: string): Manifest {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(`${MANIFEST_NAME} is not valid JSON.`);
  }
  if (!isObject(raw) || !isManifest(raw)) throw new Error(`Not a Robot Studio project (${MANIFEST_NAME} has no "format").`);
  if (raw.format !== PACKAGE_FORMAT) throw new Error(`This project is in format "${raw.format}"; this Robot Studio reads "${PACKAGE_FORMAT}". Open it with a newer Robot Studio.`);
  if (!isObject(raw.project) || !Array.isArray(raw.files)) throw new Error(`${MANIFEST_NAME} is incomplete: "project" and "files" are required.`);
  for (const entry of raw.files) {
    if (!isObject(entry) || typeof entry.holds !== 'string') throw new Error(`${MANIFEST_NAME} lists a file without "path" and "holds".`);
    checkPath(entry.path);
  }
  return raw as unknown as Manifest;
}

/**
 * The project a package holds. `read` gives the text of a file of the package (and throws
 * when it is not there). Files are taken in the order of the manifest, each by what it
 * `holds` — which is all a reader has to know about the layout.
 */
export function unpackProject(manifest: Manifest, read: (path: string) => string, readBytes?: (path: string) => Uint8Array): Unpacked {
  const project: Record<string, unknown> = { format: manifest.schema ?? PROJECT_FORMAT, ...(isObject(manifest.settings) ? manifest.settings : {}), ...manifest.project };
  const motions: unknown[] = [];
  const firmware: unknown[] = [];
  const customModules: unknown[] = [];
  const library: unknown[] = [];
  const assets: string[] = [];
  const ofParts: Record<string, unknown>[] = [];
  const pictures = new Map<string, string>();
  const guides = new Map<string, Record<string, unknown>>();

  const json = (entry: PackageEntry): unknown => {
    try {
      return JSON.parse(read(entry.path));
    } catch (e) {
      throw new Error(`Could not read ${entry.path}: ${(e as Error).message}`);
    }
  };
  const object = (entry: PackageEntry): Record<string, unknown> => {
    const doc = json(entry);
    if (!isObject(doc)) throw new Error(`${entry.path} must hold a JSON object.`);
    return doc;
  };

  for (const entry of manifest.files) {
    switch (entry.holds) {
      case 'project':
        Object.assign(project, object(entry));
        break;
      case 'parts': {
        const doc = object(entry).parts;
        if (isObject(doc)) ofParts.push(doc);
        break;
      }
      case 'motion':
        motions.push(json(entry));
        break;
      case 'module':
        (entry.scope === 'project' ? customModules : library).push(json(entry));
        break;
      case 'guide':
        guides.set(entry.path, object(entry));
        break;
      case 'code':
        if (typeof entry.controller !== 'string' || typeof entry.file !== 'string') throw new Error(`${MANIFEST_NAME}: the source file ${entry.path} needs "controller" and "file".`);
        firmware.push({ partId: entry.controller, path: entry.file, content: read(entry.path) });
        break;
      case 'asset':
        assets.push(entry.path);
        break;
      case 'file':
        // A file of an extension stays where it is; extensions.json names it, and whoever starts it says when it is missing.
        break;
      case 'image':
        if (!readBytes) throw new Error(`${entry.path} is a picture, and this reader takes text only.`);
        try {
          const bytes = readBytes(entry.path);
          if (entry.kind === 'project-cover') project.coverImageDataUrl = projectCoverDataUrl(bytes);
          else pictures.set(entry.path, schematicImageDataUrl(bytes));
        } catch (e) {
          throw new Error(`Could not read ${entry.path}: ${(e as Error).message}`);
        }
        break;
      default:
        // Saving would drop what this reader cannot take in.
        throw new Error(`${entry.path} holds "${String(entry.holds)}", which this Robot Studio does not know. Open the project with a newer Robot Studio.`);
    }
  }

  if (Array.isArray(project.parts)) {
    for (const part of project.parts) {
      if (!isObject(part)) continue;
      for (const doc of ofParts) if (isObject(doc[part.id as string])) Object.assign(part, doc[part.id as string]);
    }
  }
  // Every appearance that names a picture file gets the picture back.
  const looks = [
    ...(Array.isArray(project.parts) ? project.parts.map((part) => isObject(part) && part.schematicAppearance) : []),
    ...(Array.isArray(project.boards) ? project.boards.map((board) => isObject(board) && board.appearance) : []),
    ...(isObject(project.schematicAppearance) ? Object.values(project.schematicAppearance) : []),
    ...(Array.isArray(project.extensions) ? project.extensions : []),
  ];
  for (const look of looks) {
    if (!isObject(look) || look.image === undefined) continue;
    const image = typeof look.image === 'string' ? pictures.get(look.image) : undefined;
    if (!image) throw new Error(`${MANIFEST_NAME}: a picture "${String(look.image)}" is named but not listed in the package.`);
    look.imageDataUrl = image;
    delete look.image;
  }
  for (const module of [...customModules, ...library]) unpackModuleGuides(module, guides, pictures);
  return { project: { ...project, motions, firmware, customModules }, library, assets };
}
