import { controlName } from './controls';
import { checkPath } from './package/format';
import { validateSchematicImageDataUrl } from './schematicAppearanceImage';
import type { Extension, ExtensionAction, ExtensionPlatform, ExtensionRole, Project } from './types';

/**
 * Extensions (brief 133): apps and tools made for one robot that run on the person's computer —
 * a control panel, the installer of one board, a script that builds its system image. Robot
 * Studio does not know every board; an agent adds what this robot needs. Pure: the names, what
 * starts a file, what a button does in words. The files themselves are on disk, in the project's
 * `extensions/<id>/` folder (docs/project-format.md).
 */

export const EXTENSIONS_FOLDER = 'extensions';
export const EXTENSION_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const ACTION_ID = /^[a-z0-9][a-z0-9-]{0,23}$/;
export const MAX_EXTENSIONS = 24;
export const MAX_EXTENSION_ACTIONS = 6;
export const MAX_EXTENSION_FILES = 2000;
/** The files of all the extensions of a project together: an exported project is one plain zip, and must open again. */
export const MAX_EXTENSION_BYTES = 256 * 1024 * 1024;

/** The icons an extension can wear, as the window and the agents are given them. */
export const EXTENSION_ICONS = ['app', 'gamepad', 'terminal', 'chip', 'disc', 'download', 'wrench', 'camera', 'chart', 'globe', 'rocket', 'lamp'] as const;
export type ExtensionIcon = (typeof EXTENSION_ICONS)[number];

/** Where an app runs (brief 174), in the order they are listed: this computer, a server, a phone. */
export const EXTENSION_PLATFORMS: ExtensionPlatform[] = ['desktop', 'server', 'mobile'];
export const PLATFORM_INFO: Record<ExtensionPlatform, { label: string; what: string }> = {
  desktop: { label: 'On this computer', what: 'Programs that run on the computer beside the robot: a control panel, an installer, a calibration helper.' },
  server: { label: 'Server and web', what: 'What runs on a server for the robot: a site, a service it reports to, a dashboard.' },
  mobile: { label: 'Phone and tablet', what: 'Apps for a phone or a tablet: a remote control, a companion app.' },
};
export const platformOf = (extension: Extension): ExtensionPlatform => extension.platform ?? 'desktop';

/** What a button does besides using the app: it makes the app from its sources, or puts it where it runs. */
export const EXTENSION_ROLES: ExtensionRole[] = ['build', 'deploy'];
export const ROLE_LABEL: Record<ExtensionRole, string> = { build: 'Build', deploy: 'Deploy' };

/** The apps of a robot by where they run: only the platforms that have one. */
export function appGroups(extensions: Extension[]): { platform: ExtensionPlatform; apps: Extension[] }[] {
  return EXTENSION_PLATFORMS.map((platform) => ({ platform, apps: extensions.filter((e) => platformOf(e) === platform) })).filter((g) => g.apps.length);
}

/** What starts a file: its interpreter, or the file itself. */
export type Launcher = 'python' | 'node' | 'program' | 'batch' | 'powershell' | 'shell';
const BY_TYPE: Record<string, Launcher> = { py: 'python', pyw: 'python', js: 'node', mjs: 'node', cjs: 'node', exe: 'program', bat: 'batch', cmd: 'batch', ps1: 'powershell', sh: 'shell' };
const typeOf = (file: string): string => file.slice(file.lastIndexOf('.') + 1).toLowerCase();

/** How a file of an extension is started; null for a file that is not a program (a page or a document can be opened instead). */
export const launcherOf = (file: string): Launcher | null => BY_TYPE[typeOf(file)] ?? null;
export const RUNNABLE_TYPES = Object.keys(BY_TYPE).map((type) => `.${type}`).join(', ');

/**
 * What an "open" button may open: a page or a document. Opening is done by the computer itself, which would
 * *start* an installer, a shortcut or a script handed to it — a program is run by a "run" button, which says so.
 */
const OPENABLE = new Set(['html', 'htm', 'pdf', 'txt', 'md', 'csv', 'json', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg']);
export const isOpenable = (file: string): boolean => OPENABLE.has(typeOf(file));
export const OPENABLE_TYPES = [...OPENABLE].map((type) => `.${type}`).join(', ');

const TEXT = new Set(['py', 'pyw', 'js', 'mjs', 'cjs', 'ts', 'json', 'html', 'htm', 'css', 'md', 'txt', 'bat', 'cmd', 'ps1', 'sh', 'ini', 'cfg', 'conf', 'toml', 'yaml', 'yml', 'csv', 'xml', 'svg', 'ino', 'h', 'hpp', 'c', 'cpp']);
/** A file a person can read as text, by its type. */
export const isTextFile = (file: string): boolean => TEXT.has(typeOf(file));

/** Where an extension, or one of its files, is in the project package. */
export const extensionPath = (id: string, file?: string): string => `${EXTENSIONS_FOLDER}/${id}${file ? `/${file}` : ''}`;

/** An extension by its id or its title. */
export function extensionOf(project: Project, ref: string): Extension {
  const all = project.extensions ?? [];
  const found = all.find((e) => e.id === ref) ?? all.find((e) => e.title === ref);
  if (!found) throw new Error(`Extension "${ref}" does not exist. Extensions: ${all.map((e) => `${e.id} (${e.title})`).join(', ') || 'none — add one with set_extension'}.`);
  return found;
}

/** A button of an extension by its id; without one, its first. */
export function actionOf(extension: Extension, id?: string): ExtensionAction {
  const found = id === undefined ? extension.actions[0] : extension.actions.find((a) => a.id === id);
  if (!found) throw new Error(extension.actions.length ? `${extension.title} has no button "${id}". Its buttons: ${extension.actions.map((a) => `${a.id} (${a.label})`).join(', ')}.` : `${extension.title} has no button yet: it only keeps files.`);
  return found;
}

/** What a button starts, as a person would type it: "python remote.py --check". */
export function actionCommand(action: ExtensionAction): string {
  if (action.kind === 'open') return `open ${action.file}`;
  if (action.kind === 'code') return `python ${action.path}`;
  const lead = { python: 'python ', node: 'node ', powershell: 'powershell ', shell: 'sh ', program: '', batch: '' }[launcherOf(action.file) ?? 'program'];
  return `${lead}${[action.file, ...(action.args ?? [])].join(' ')}`;
}

/** What a button does, in a sentence — what a person reads before allowing it. */
export function describeAction(project: Project, action: ExtensionAction): string {
  if (action.kind === 'open') return `Opens ${action.file} with this computer's own app for it.`;
  if (action.kind === 'code') {
    const part = project.parts.find((p) => p.id === action.partId);
    return `Runs ${action.path} of ${action.partId}${part ? ` (${part.name})` : ''} on this computer with Python, as the Code place does.`;
  }
  const how = { python: 'with Python', node: 'with Node.js', powershell: 'with PowerShell', shell: 'with the shell', program: 'as a program', batch: 'as a batch script' }[launcherOf(action.file) ?? 'program'];
  return `Starts ${action.file} on this computer ${how}. It runs as you, with your files and your network.`;
}

/** What an extension is for, when it is for one thing: "U1 · Gait controller", "the control forward". */
export function extensionTarget(project: Project, extension: Extension): string | undefined {
  const part = project.parts.find((p) => p.id === extension.partId);
  const control = project.controls.find((c) => c.id === extension.controlId);
  const names = [part && `${part.id} · ${part.name}`, control && `the control ${controlName(project, control)}`].filter(Boolean);
  return names.length ? names.join(', ') : undefined;
}

/** A file of an extension as it may be named: inside its folder, and writable on every system. */
export function extensionFile(id: string, file: unknown): string {
  if (typeof file !== 'string') throw new Error('A file of an extension is named by its path inside the extension, e.g. "remote.py" or "web/index.html".');
  checkPath(extensionPath(id, checkPath(file)));
  return file;
}

/** A target that is gone is forgotten, and so is a button whose controller file is gone; the extension and its files stay. */
export function pruneExtensions(project: Project): void {
  if (!project.extensions?.length) return;
  const parts = new Set(project.parts.map((p) => p.id));
  const controls = new Set(project.controls.map((c) => c.id));
  for (const extension of project.extensions) {
    if (extension.partId && !parts.has(extension.partId)) delete extension.partId;
    if (extension.controlId && !controls.has(extension.controlId)) delete extension.controlId;
    extension.actions = extension.actions.filter((a) => a.kind !== 'code' || project.firmware.some((f) => f.partId === a.partId && f.path === a.path));
  }
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** An argument a button may give its program: a short text on one line. */
export const isArgument = (v: unknown): v is string => typeof v === 'string' && v.length <= 200 && !/[\x00-\x1f]/.test(v);

/** The extensions of a project file, as read: the well-formed ones, each with the buttons that still have their file. */
export function normalizeExtensions(raw: unknown): Extension[] {
  if (!Array.isArray(raw)) return [];
  const out: Extension[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object' || !isText(e.id) || !EXTENSION_ID.test(e.id) || !isText(e.title) || out.some((x) => x.id === e.id)) continue;
    const files: string[] = [];
    for (const file of Array.isArray(e.files) ? e.files : []) {
      try {
        if (!files.includes(extensionFile(e.id, file))) files.push(file);
      } catch {
        /* a path that leaves the folder is not a file of the extension */
      }
    }
    const actions: ExtensionAction[] = [];
    for (const a of Array.isArray(e.actions) ? e.actions : []) {
      if (!a || !isText(a.id) || !isText(a.label) || actions.some((x) => x.id === a.id)) continue;
      const base = { id: a.id, label: a.label, ...(isText(a.detail) ? { detail: a.detail } : {}), ...(EXTENSION_ROLES.includes(a.role) ? { role: a.role as ExtensionRole } : {}) };
      const args: unknown[] = Array.isArray(a.args) ? a.args : [];
      // A file from elsewhere is held to what the command allows: plain arguments, a page or a document to open.
      if (a.kind === 'run' && files.includes(a.file) && launcherOf(a.file) && args.every(isArgument)) actions.push({ ...base, kind: 'run', file: a.file, ...(args.length ? { args: args as string[] } : {}) });
      else if (a.kind === 'open' && files.includes(a.file) && isOpenable(a.file)) actions.push({ ...base, kind: 'open', file: a.file });
      else if (a.kind === 'code' && isText(a.partId) && isText(a.path)) actions.push({ ...base, kind: 'code', partId: a.partId, path: a.path });
    }
    let image: string | undefined;
    try {
      image = e.imageDataUrl === undefined ? undefined : validateSchematicImageDataUrl(e.imageDataUrl);
    } catch {
      /* a picture that is not one is left out; the icon shows */
    }
    out.push({
      id: e.id,
      title: e.title,
      ...(isText(e.description) ? { description: e.description } : {}),
      ...((EXTENSION_ICONS as readonly string[]).includes(e.icon) ? { icon: e.icon } : {}),
      ...(typeof e.color === 'string' && /^#[0-9a-f]{6}$/i.test(e.color) ? { color: e.color } : {}),
      ...(image ? { imageDataUrl: image } : {}),
      ...(isText(e.partId) ? { partId: e.partId } : {}),
      ...(isText(e.controlId) ? { controlId: e.controlId } : {}),
      ...(EXTENSION_PLATFORMS.includes(e.platform) && e.platform !== 'desktop' ? { platform: e.platform as ExtensionPlatform } : {}),
      files,
      actions,
    });
  }
  return out;
}
