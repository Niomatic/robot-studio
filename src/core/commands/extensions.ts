import { controlOf } from '../controls';
import { ACTION_ID, EXTENSION_ICONS, EXTENSION_ID, EXTENSION_PLATFORMS, EXTENSION_ROLES, platformOf, MAX_EXTENSIONS, MAX_EXTENSION_ACTIONS, MAX_EXTENSION_FILES, OPENABLE_TYPES, RUNNABLE_TYPES, actionCommand, extensionFile, extensionOf, extensionPath, extensionTarget, isArgument, isOpenable, launcherOf } from '../extensions';
import { validateSchematicImageDataUrl } from '../schematicAppearanceImage';
import type { Extension, ExtensionAction, ExtensionPlatform, ExtensionRole, ModuleLookup, Project } from '../types';

/** A button as it is given: its id may be left out (it is made from the label), its controller named by id or by name. */
export type ExtensionActionInput = { id?: string; label: string; detail?: string; role?: ExtensionRole } & ({ kind: 'run'; file: string; args?: string[] } | { kind: 'open'; file: string } | { kind: 'code'; partId: string; path: string });

/**
 * Commands on extensions — the apps and tools made for this robot (brief 133). They change what the project
 * says an extension is; its files are put on disk by the server (src/server/extensions), which then gives
 * the whole list here.
 */
export type ExtensionCommand =
  /**
   * Make or change an extension. A field left out stays as it is; null takes it away. `files`, when given, is
   * the complete list of its files; `actions`, when given, all its buttons.
   */
  | { type: 'extension.set'; id: string; title?: string; description?: string | null; icon?: string | null; color?: string | null; imageDataUrl?: string | null; partId?: string | null; controlId?: string | null; platform?: ExtensionPlatform | null; files?: string[]; actions?: ExtensionActionInput[] }
  | { type: 'extension.remove'; id: string };

type Result = Record<string, unknown>;

export const EXTENSION_ID_RULE = 'id names the extension and its folder: 2–40 lowercase letters, digits or "-", starting with a letter or digit, e.g. "remote-control".';

function button(p: Project, lookup: ModuleLookup, extension: Extension, given: ExtensionActionInput, taken: Set<string>): ExtensionAction {
  const label = String(given?.label ?? '').trim().slice(0, 32);
  if (!label) throw new Error('A button needs a label: what is written on it, e.g. "Run" or "Flash the board".');
  const id = given.id ?? label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  if (!ACTION_ID.test(id)) throw new Error(`The button "${label}" needs an id of 1–24 lowercase letters, digits or "-".`);
  if (taken.has(id)) throw new Error(`Two buttons of ${extension.title} are called "${id}": give each its own id.`);
  taken.add(id);
  const detail = given.detail?.trim().slice(0, 160);
  if (given.role !== undefined && !EXTENSION_ROLES.includes(given.role)) throw new Error(`A button's role is ${EXTENSION_ROLES.map((r) => `"${r}"`).join(' or ')} — it builds the app from its sources, or puts it where it runs — or is left out for a button that uses the app.`);
  if (given.role && given.kind === 'open') throw new Error(`The button "${label}" opens a page: it cannot build or deploy. Give the role to a button that runs a script.`);
  const base = { id, label, ...(detail ? { detail } : {}), ...(given.role ? { role: given.role } : {}) };

  if (given.kind === 'code') {
    const part = p.parts.find((x) => x.id === given.partId) ?? p.parts.find((x) => x.name === given.partId);
    if (!part || !lookup(part.moduleId)?.programmable) throw new Error(`"${given.partId}" is not a controller of this robot: a code button runs a Python file of a controller.`);
    const files = p.firmware.filter((f) => f.partId === part.id).map((f) => f.path);
    if (!files.includes(given.path)) throw new Error(`${part.id} has no file "${given.path}". Its files: ${files.join(', ') || 'none'}.`);
    if (!/\.py$/i.test(given.path)) throw new Error('Only a Python file (.py) of a controller is run on this computer; a sketch is built and uploaded.');
    return { ...base, kind: 'code', partId: part.id, path: given.path };
  }
  if (given.kind !== 'run' && given.kind !== 'open') throw new Error('A button\'s kind is "run" (start a file of the extension), "open" (open a file of the extension with the computer\'s app for it) or "code" (run a Python file of a controller).');
  if (!extension.files.includes(given.file)) throw new Error(`The button "${label}" names "${given.file}", which is not a file of ${extension.title}. Its files: ${extension.files.slice(0, 20).join(', ') || 'none yet'}.`);
  if (given.kind === 'open') {
    if (!isOpenable(given.file)) throw new Error(`"${given.file}" is not a page or a document: an "open" button opens a file of type ${OPENABLE_TYPES}. A program is started by kind "run".`);
    return { ...base, kind: 'open', file: given.file };
  }
  if (!launcherOf(given.file)) throw new Error(`"${given.file}" cannot be started: a button runs a file of type ${RUNNABLE_TYPES}. Use kind "open" for a page or a document.`);
  const args = given.args ?? [];
  if (!Array.isArray(args) || args.length > 16 || !args.every(isArgument)) throw new Error('args is a list of at most 16 texts of at most 200 characters each, without line breaks.');
  return { ...base, kind: 'run', file: given.file, ...(args.length ? { args: [...args] } : {}) };
}

export const extensionSummary = (p: Project, e: Extension): Result => ({
  id: e.id,
  title: e.title,
  folder: extensionPath(e.id),
  ...(extensionTarget(p, e) ? { for: extensionTarget(p, e) } : {}),
  platform: platformOf(e),
  files: e.files.length,
  buttons: e.actions.map((a) => ({ id: a.id, label: a.label, ...(a.role ? { role: a.role } : {}), starts: actionCommand(a) })),
});

function set(p: Project, cmd: Extract<ExtensionCommand, { type: 'extension.set' }>, lookup: ModuleLookup): Result {
  if (typeof cmd.id !== 'string' || !EXTENSION_ID.test(cmd.id)) throw new Error(EXTENSION_ID_RULE);
  const all = (p.extensions ??= []);
  const existing = all.find((e) => e.id === cmd.id);
  if (!existing && all.length >= MAX_EXTENSIONS) throw new Error(`A robot holds at most ${MAX_EXTENSIONS} extensions.`);
  const e: Extension = existing ?? { id: cmd.id, title: '', files: [], actions: [] };

  if (cmd.title !== undefined) e.title = String(cmd.title).trim().slice(0, 60);
  if (!e.title) throw new Error('An extension needs a title: what the person reads on its card, e.g. "Remote control".');
  if (all.some((x) => x !== e && x.title === e.title)) throw new Error(`Another extension is already called "${e.title}".`);
  const description = cmd.description?.trim().slice(0, 400);
  if (description) e.description = description;
  else if (cmd.description !== undefined) delete e.description;

  if (cmd.icon === null) delete e.icon;
  else if (cmd.icon !== undefined) {
    if (!(EXTENSION_ICONS as readonly string[]).includes(cmd.icon)) throw new Error(`icon is one of ${EXTENSION_ICONS.join(', ')}.`);
    e.icon = cmd.icon;
  }
  if (cmd.color === null) delete e.color;
  else if (cmd.color !== undefined) {
    if (!/^#[0-9a-f]{6}$/i.test(cmd.color)) throw new Error('color is "#rrggbb".');
    e.color = cmd.color.toLowerCase();
  }
  if (cmd.imageDataUrl === null) delete e.imageDataUrl;
  else if (cmd.imageDataUrl !== undefined) e.imageDataUrl = validateSchematicImageDataUrl(cmd.imageDataUrl);

  if (cmd.partId === null) delete e.partId;
  else if (cmd.partId !== undefined) {
    const part = p.parts.find((x) => x.id === cmd.partId) ?? p.parts.find((x) => x.name === cmd.partId);
    if (!part) throw new Error(`Part "${cmd.partId}" does not exist: an extension is for a part of this robot (a board), a control, or the robot as a whole.`);
    e.partId = part.id;
  }
  if (cmd.controlId === null) delete e.controlId;
  else if (cmd.controlId !== undefined) e.controlId = controlOf(p, cmd.controlId).id;
  if (cmd.platform === null || cmd.platform === 'desktop') delete e.platform;
  else if (cmd.platform !== undefined) {
    if (!EXTENSION_PLATFORMS.includes(cmd.platform)) throw new Error(`platform says where the app runs: ${EXTENSION_PLATFORMS.join(', ')} (desktop — this computer — when left out).`);
    e.platform = cmd.platform;
  }

  if (cmd.files !== undefined) {
    if (!Array.isArray(cmd.files) || cmd.files.length > MAX_EXTENSION_FILES) throw new Error(`An extension holds at most ${MAX_EXTENSION_FILES} files: give what it needs to run, not what it is built from (no node_modules, .git or build output).`);
    const seen = new Set<string>();
    for (const file of cmd.files) {
      const key = extensionFile(e.id, file).toLowerCase();
      // Two names that differ only in case are one file on this computer.
      if (seen.has(key)) throw new Error(`"${file}" is named twice among the files of ${e.title}.`);
      seen.add(key);
    }
    e.files = [...cmd.files];
  }
  // The buttons are checked again whatever changed: each still has its file.
  const given: ExtensionActionInput[] = cmd.actions ?? e.actions;
  if (!Array.isArray(given) || given.length > MAX_EXTENSION_ACTIONS) throw new Error(`An extension has at most ${MAX_EXTENSION_ACTIONS} buttons.`);
  const taken = new Set<string>();
  e.actions = given.map((a) => button(p, lookup, e, a, taken));

  if (!existing) all.push(e);
  return extensionSummary(p, e);
}

function remove(p: Project, cmd: Extract<ExtensionCommand, { type: 'extension.remove' }>): Result {
  const extension = extensionOf(p, cmd.id);
  p.extensions = (p.extensions ?? []).filter((e) => e !== extension);
  if (!p.extensions.length) delete p.extensions;
  return { removed: extension.id, title: extension.title, files: extension.files.length };
}

export function applyExtensionCommand(p: Project, cmd: ExtensionCommand, lookup: ModuleLookup): Result {
  return cmd.type === 'extension.set' ? set(p, cmd, lookup) : remove(p, cmd);
}
