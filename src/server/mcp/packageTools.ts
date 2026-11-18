import { join } from 'node:path';
import { z } from 'zod';
import { ARCHIVE_EXTENSION, FOLDERS, MANIFEST_NAME } from '@core/package';
import { isKicadPath } from '../kicad/KicadSchematicImport';
import type { McpContext, ToolRegistrar } from '../mcp';

const MAX_CHARS = 60_000;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'robot';

/** MCP tools for the project as it is kept on disk: its package (docs/project-format.md). */
export function registerPackageTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store } = ctx;

  tool(
    'list_project_files',
    {
      description: `The project as it is saved: a folder with a standard layout and the manifest (${MANIFEST_NAME}) that names every file in it. Returns the folder, what each standard folder is for, and every file with what it is and its size — the mechanical design, the schematic and PCB, the code, the controls, the custom parts, and a copy of every standard part the robot uses.`,
    },
    () => ({ ...store.listing(), folders: FOLDERS }),
  );

  tool(
    'read_project_file',
    {
      description: 'One file of the project package as it would be saved now — for example "mechanical/mates.json" or "code/U1/main.ino" (paths from list_project_files). To change the design use the other tools, not the files.',
      input: { path: z.string(), offset: z.number().int().min(0).optional().describe('First character to return (default 0)') },
    },
    (a) => {
      const text = store.fileText(a.path);
      if (text === null) return { path: a.path, binary: true };
      const from = a.offset ?? 0;
      return { path: a.path, chars: text.length, text: text.slice(from, from + MAX_CHARS), ...(text.length > from + MAX_CHARS ? { more_from: from + MAX_CHARS } : {}) };
    },
  );

  tool(
    'export_project',
    { description: `Export the whole project as one file, <name>${ARCHIVE_EXTENSION} (its package as a plain zip inside), in Robot Studio's exports folder. It holds everything — open_project on another machine gives the same robot.` },
    () => store.exportArchive(join(ctx.solids.exportsDir, `${slug(store.project.name)}${ARCHIVE_EXTENSION}`)),
  );

  tool(
    'open_project',
    {
      description: `Open a project from disk: the path of a project folder's ${MANIFEST_NAME}, of the folder itself, or of an exported ${ARCHIVE_EXTENSION} file (it is unpacked into the projects folder) — told apart by what the file holds. Older files open too: a project.robotstudio manifest, a .robotstudio.zip export, a single-file project from before packages (converted beside itself). A KiCad schematic (.kicad_sch, its root sheet) or KiCad project (.kicad_pro) is read into a new project: each page of its hierarchy a page of one board, each component a part under its own reference with its symbol and footprint, each net a net — symbols where KiCad has them, the wires drawn again by the studio; what could not be taken over comes back as warnings. KiCad 9 or newer reads it; nothing of the KiCad project is written to. The current project stays saved on disk.`,
      write: true,
      input: { path: z.string() },
    },
    async (a) => isKicadPath(a.path) && ctx.openKicad ? ctx.openKicad(a.path, 'mcp') : ({ file: store.openFile(a.path, 'mcp'), name: store.project.name, parts: store.project.parts.length }),
  );
}
