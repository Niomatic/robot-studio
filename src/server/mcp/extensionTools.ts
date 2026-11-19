import { z } from 'zod';
import { EXTENSIONS_FOLDER, EXTENSION_ICONS, MAX_EXTENSION_ACTIONS, MAX_EXTENSION_BYTES, MAX_EXTENSION_FILES, OPENABLE_TYPES, RUNNABLE_TYPES, actionOf, describeAction, extensionOf } from '@core/extensions';
import type { ExtensionService } from '../extensions/ExtensionService';
import type { McpContext, ToolRegistrar } from '../mcp';
import { pictureFile } from './schematicAppearanceTools';

const role = z.enum(['build', 'deploy']).optional().describe('"build" for a button that makes the app from its sources, "deploy" for one that puts it where it runs; left out for a button that uses it');

const button = z.union([
  z.object({ id: z.string().optional(), label: z.string().min(1), detail: z.string().optional(), role, kind: z.literal('run'), file: z.string().min(1).describe('A file of the extension, started by what it is'), args: z.array(z.string()).optional() }).strict(),
  z.object({ id: z.string().optional(), label: z.string().min(1), detail: z.string().optional(), kind: z.literal('open'), file: z.string().min(1).describe('A page or a document of the extension, opened with the computer\'s own app for it (an .html page, a PDF) — never a program') }).strict(),
  z.object({ id: z.string().optional(), label: z.string().min(1), detail: z.string().optional(), role, kind: z.literal('code'), partId: z.string().min(1).describe('A controller, by id or name'), path: z.string().min(1).describe('A .py file of that controller') }).strict(),
]);

/**
 * MCP tools for extensions (brief 133): the apps and tools an agent makes for one robot — what Robot
 * Studio does not know by itself — kept in the project and shown in the Build place with buttons.
 */
export function registerExtensionTools(tool: ToolRegistrar, ctx: McpContext, extensions: ExtensionService): void {
  const { approvals, store } = ctx;

  tool(
    'list_extensions',
    {
      description: `The project's extensions — shown to the person as "Apps & tools" in the Build place: programs made for this robot that run on the person's computer and are not the program of a board (a control panel, the installer of one board, a script that builds its system image). Each with what it is for, its folder on this computer, its files, what each of its buttons starts, and whether the person has allowed it to run. Also the rules: where the files live (${EXTENSIONS_FOLDER}/<id>/ in the project package), what a button can start, and the limits.`,
    },
    () => ({
      extensions: extensions.list(),
      rules: {
        folder: `${store.folderPath.replace(/\\/g, '/')}/${EXTENSIONS_FOLDER}/<id>/`,
        runnable: `A "run" button starts a file of type ${RUNNABLE_TYPES}: .py with the person's chosen Python, .js/.mjs/.cjs with Robot Studio's own JavaScript engine (Node.js — nothing to install), .exe as it is, .bat/.cmd and .ps1 on Windows, .sh with sh. It runs in the extension's folder, with ROBOT_STUDIO_PROJECT set to the project folder; its output goes to the Run console. An "open" button opens a page or a document (${OPENABLE_TYPES}) with the computer's app for it — never a program. A "code" button runs a controller's Python file as the Code place does.`,
        limits: `${MAX_EXTENSION_FILES} files per extension, ${MAX_EXTENSION_BYTES / 1024 / 1024} MB for all the extensions of a project together, ${MAX_EXTENSION_ACTIONS} buttons, icons: ${EXTENSION_ICONS.join(', ')}.`,
      },
    }),
  );

  tool(
    'set_extension',
    {
      description:
        `Add an extension to the project, or change one — an app or a tool made for this robot, when the robot needs something Robot Studio does not do by itself: a control panel for it, the installer or flasher of one particular board, a script that builds or writes its operating-system image, a calibration helper. It is not for the program of a board (write_firmware) and not for what the studio already does (build_firmware, upload_firmware, deploy_controller, export_build): add one only when it earns its place.\n` +
        `Its files go into the project, in ${EXTENSIONS_FOLDER}/<id>/, and travel with it. Give them as "files" (each with its text, or "from": the absolute path of a file on this computer — for anything binary), as "folder" (an absolute path: every file in it, paths kept) or as "archive" (an absolute path to a .zip, unpacked; one top folder is stripped). Files are added or replaced; removeFiles deletes. Copying from this computer (from, folder, archive) waits for the person's approval — it could bring any file of theirs into the project; files given as text need none. Give what it needs to run, not what it is built from. Keep it self-contained: Python's standard library, or plain JavaScript — the person may have nothing else installed.\n` +
        `"actions" are its buttons (all of them, each time they are given): kind "run" starts a file of the extension (${RUNNABLE_TYPES}) with optional args; "open" opens a page or a document of it with the computer's app (an .html page in the browser; never a program); "code" runs a Python file of a controller on this computer — the way to put a Run button in Build for code that lives in the Code place. The first button is the main one.\n` +
        `Say what it is for: partId (the board it serves, shown with that controller in Build → Program) or controlId (a control); leave both out when it is for the robot as a whole. Say where it runs with platform: "desktop" (this computer; the default), "server" (a site or a service the robot needs on a server) or "mobile" (an app for a phone or a tablet) — the Build place lists the apps under those three. An app that is built or deployed gets a button for each with its role: role "build" on the button that runs the script which makes it from its sources, role "deploy" on the one that puts it on the server or the phone; such a script runs on this computer like any other, after the person's yes, and says in its output what it did. Give it a short title, one or two sentences of description, an icon and a color, or a square picture (imageFile). A field left out stays as it is; null clears description, icon, color, picture, partId or controlId. Nothing is run by this call: the person presses the button (or run_extension asks them).`,
      write: true,
      input: {
        id: z.string().describe('Names the extension and its folder: lowercase letters, digits and "-", e.g. "remote-control"'),
        title: z.string().optional().describe('Required when the extension is new'),
        description: z.string().nullable().optional(),
        icon: z.enum(EXTENSION_ICONS).nullable().optional(),
        color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable().optional(),
        imageFile: z.string().max(1024).nullable().optional().describe('Absolute path of a square PNG, JPEG or WebP (at most 256 KiB) shown in place of the icon'),
        partId: z.string().nullable().optional(),
        controlId: z.string().nullable().optional(),
        platform: z.enum(['desktop', 'server', 'mobile']).nullable().optional().describe('Where the app runs: desktop (this computer, the default), server, mobile'),
        actions: z.array(button).max(MAX_EXTENSION_ACTIONS).optional(),
        files: z.array(z.object({ path: z.string().min(1).describe('Inside the extension: "remote.py", "web/index.html"'), text: z.string().optional(), from: z.string().optional() }).strict()).optional(),
        folder: z.string().optional(),
        archive: z.string().optional(),
        removeFiles: z.array(z.string()).optional(),
      },
    },
    async ({ imageFile, ...a }) => {
      // Text is the agent's own; a path on this computer could be anybody's file, and what is in the project the agent can read back.
      const copied = [...(a.files ?? []).flatMap((f) => (f.from !== undefined ? [f.from] : [])), ...(a.folder !== undefined ? [`${a.folder} (the whole folder)`] : []), ...(a.archive !== undefined ? [`${a.archive} (unpacked)`] : [])];
      if (copied.length) await approvals.require('files', `Copy files into ${a.title ?? a.id}`, `An agent wants to copy from this computer into the project's ${EXTENSIONS_FOLDER}/${a.id} folder: ${copied.slice(0, 6).join(', ')}${copied.length > 6 ? ` and ${copied.length - 6} more` : ''}. They become part of the project, where the agent can read them.`);
      return extensions.put({ ...a, ...(imageFile === null ? { imageDataUrl: null } : imageFile !== undefined ? { imageDataUrl: pictureFile(imageFile) } : {}) }, 'mcp');
    },
  );

  tool(
    'remove_extension',
    {
      description: 'Take an extension out of the project (by id or title). Its files stay in the project folder, so Undo brings it back whole; deleteFiles also deletes them from disk, which cannot be undone.',
      write: true,
      input: { id: z.string(), deleteFiles: z.boolean().optional() },
    },
    (a) => extensions.remove(a.id, !!a.deleteFiles, 'mcp'),
  );

  tool(
    'run_extension',
    {
      description: "Press a button of an extension: start its program on the person's computer, or open its file. Waits for the person's approval — the program runs as them. A program's output goes to the Run console: read_run_output for what it printed, stop_run to stop it; one job runs at a time. Without action, the first button.",
      input: { id: z.string(), action: z.string().optional() },
    },
    async (a) => {
      const extension = extensionOf(store.project, a.id);
      const action = actionOf(extension, a.action);
      await approvals.require('run', `Run ${extension.title} · ${action.label}`, `An agent wants to press "${action.label}" of ${extension.title}. ${describeAction(store.project, action)}`);
      // A yes for this press only: what the person allows an agent may be a standing answer, so nothing is remembered from it.
      return extensions.run(extension.id, action.id, 'once');
    },
  );
}
