import { z } from 'zod';
import { SCHEMATIC_EXPORT_FORMATS, type SchematicExportFormat } from '@core/schematicExport';
import { join } from 'node:path';
import { MAKE_FORMATS } from '@core/build';
import { BOARD_FILE_FORMATS, type BoardFileFormat, type BoardFiles } from '../board/BoardFiles';
import type { KicadService } from '../kicad/KicadService';
import type { ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

export function registerKicadTools(tool: ToolRegistrar, kicad: KicadService, boardFiles?: BoardFiles): void {
  const scope = { boardId: z.string().optional().describe('Limit to one independent board; omit for legacy whole-project schematic/primary PCB') };
  tool('get_kicad_status', { description: 'Find the local KiCad CLI, its version and availability, attached-component model compatibility and the verified headless Freerouting runtime. General CLI exports require KiCad 9+; component transforms and the DSN/SES bridge report their exact verified version. This never installs or downloads tools.' }, () => kicad.status());
  tool('export_kicad_schematic', { description: 'Export the whole electrical system or one board sheet as a real KiCad schematic. A board sheet contains only its members and local endpoints of named cable nets. Does not require KiCad installation or change the project.', input: scope }, (args) => kicad.exportSchematic(args.boardId));
  tool('export_schematic', {
    description: `What the Schematic place's Export dialog does: the schematic in the formats asked for — ${SCHEMATIC_EXPORT_FORMATS.map((format) => `${format.id} (${format.name}: ${format.what})`).join('; ')} — written into a new folder (named after the robot, never one that is already there) inside "folder", an existing folder given as a full path; without it, where the window last chose, else the app's exports folder. Every format but kicad is drawn by KiCad 9+ (get_kicad_status). Starts a job: poll get_kicad_job for the folder and the files. Without boardId, the whole robot. The project is not changed.`,
    input: {
      ...scope,
      formats: z.array(z.enum(SCHEMATIC_EXPORT_FORMATS.map((format) => format.id) as [SchematicExportFormat, ...SchematicExportFormat[]])).min(1).describe('One or more formats'),
      folder: z.string().optional().describe('An existing folder (full path); the export\'s own folder is made inside it'),
    },
  }, (args) => kicad.startSchematicExport(args));
  tool('run_kicad_check', { description: 'Start native KiCad ERC/DRC on an immutable system or selected-board snapshot. Poll get_kicad_job for findings and source revision. No saved design is changed.', input: { ...scope, kind: z.enum(['erc', 'drc']) } }, (args) => kicad.startCheck(args.kind, args.boardId));
  tool('export_kicad_fabrication', { description: 'Start native KiCad fabrication for one independent board: DRC, Gerbers, drill and board-member BOM. Poll get_kicad_job; findings remain visible and engineering review is required.', input: scope }, (args) => kicad.startFabrication(args.boardId));
  tool('export_pcb_3d', { description: 'Export one independent PCB as a native KiCad STEP solid or GLB 3D file from an immutable source snapshot. Includes real board thickness, drilled holes, pads and tracks; available component models only. Starts a cancellable job; poll get_kicad_job and check stale/warnings. Never changes the saved design.', input: { ...scope, format: z.enum(['step', 'glb']) } }, (args) => kicad.startModel(args.format, args.boardId));
  if (boardFiles) {
    tool(
      'export_board_files',
      {
        description:
          `A circuit board's files in one of the formats it is made from (brief 211) — never a STEP, which makes no board: ${BOARD_FILE_FORMATS.map((f) => `"${f}" (${MAKE_FORMATS[f].name}: ${MAKE_FORMATS[f].what})`).join('; ')}. ` +
          'KiCad writes all but the assembly files from the native board, its pours filled (get_kicad_status says whether it is found); without it only "gerber" (the studio\'s own writer, without pours) and "assembly" are written. Altium Designer has no open file format: give an Altium user the KiCad project — its Import Wizard reads it — or IPC-2581 / ODB++. No rule check is run: run_pcb_drc or export_kicad_fabrication (the whole checked package) do that. ' +
          'The file goes to "file" (a full path) or to Robot Studio\'s exports folder; its path is returned.',
        write: true,
        input: {
          boardId: z.string().optional().describe('The board (list_boards); omit for the main board'),
          format: z.enum(BOARD_FILE_FORMATS as [BoardFileFormat, ...BoardFileFormat[]]),
          file: z.string().optional().describe('Full path of the file to write'),
        },
      },
      (args) => settleWithin(boardFiles.write(args.boardId, args.format, args.file ?? join(kicad.exportsFolder, `${(args.boardId ?? 'board').toLowerCase()}${MAKE_FORMATS[args.format].ext}`)), 'Writing the board\'s files', 'export_board_files again'),
    );
  }
  tool('get_kicad_job', { description: 'Read a KiCad job, including completed output files, errors, structured rule findings and whether its source design has since changed.', input: { id: z.string() } }, (args) => kicad.job(args.id));
  tool('cancel_kicad_job', { description: 'Cancel a running native KiCad job. Partial files stay in that job\'s export folder; no previous export or saved project is replaced.', input: { id: z.string() } }, (args) => kicad.cancel(args.id));
}
