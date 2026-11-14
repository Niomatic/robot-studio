import { z } from 'zod';
import type { Command } from '@core/commands';
import { FIT_HELP } from '@core/drawing/tolerance';
import type { ToolRegistrar } from '../mcp';
import type { DrawingService } from '../solids/DrawingService';
import { settleWithin } from './settle';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

const featureTolerance = z.object({
  feature: z.enum(['hole', 'shaft']).describe('A hole (material around it) or a shaft / round boss'),
  diameter: z.number().positive().describe('Nominal diameter in mm, as the part is modelled: every round face of this kind and diameter is meant …'),
  near: vec3.optional().describe("… unless this is given: a point on the axis of the one that is meant, in the part's own frame (get_faces or get_drawing give the centres)"),
  fit: z.string().optional().describe(`ISO 286 tolerance class: ${FIT_HELP}. Capital letters on a hole, small ones on a shaft`),
  limits: z.tuple([z.number(), z.number()]).optional().describe('Instead of a fit: [upper, lower] limit deviations in mm, e.g. [0.05, 0]'),
  ra_um: z.number().positive().optional().describe('Roughness of this surface, Ra in µm'),
  note: z.string().optional().describe('A few words for the maker, e.g. "ream", "press fit for F693ZZ"'),
});

/** MCP tools for how exact a made part has to be, and for its manufacturing drawing. */
export function registerDrawingTools(tool: ToolRegistrar, drawings: DrawingService, run: (cmd: Command) => Record<string, unknown>): void {
  tool(
    'set_tolerances',
    {
      description:
        'Say how exact a made part has to be — what its manufacturing drawing then states. ' +
        'tolerance: the general class of ISO 2768-1 for every size without a tolerance of its own — "f" fine (±0.05 up to 6 mm, ±0.1 to 30, ±0.15 to 120), "m" medium (±0.1, ±0.2, ±0.3), "c" coarse (±0.2 to 3 mm, ±0.3 to 6, ±0.5 to 30, ±0.8 to 120), "v" very coarse. As a guide: machined parts m or f, laser-cut sheet m, FDM prints c. ' +
        'tolerances: fits or limits on single holes and shafts, found by what they are (kind, diameter and, to mean one of several, a point on its axis) — never by an index, so they survive an edit of the part; the list replaces the one before. ' +
        'ra_um: roughness of all surfaces, Ra in µm (preferred values 0.4, 0.8, 1.6, 3.2, 6.3, 12.5, 25). finish: surface treatment in words. revision: of the drawing. ' +
        'A field left out stays as it is; null clears it. Returns what the part now carries; a tolerance that matches no feature is reported in design_feedback (drawing.unmatched). ' +
        'Example: a bearing seat and a general class — {"moduleId":"custom.arm","tolerance":"m","tolerances":[{"feature":"hole","diameter":8,"near":[0,0,-40],"fit":"H7","note":"seat of F693ZZ"}]}',
      write: true,
      input: {
        moduleId: z.string().describe('A made part of this project (a custom module with a manufacturing process)'),
        tolerance: z.enum(['f', 'm', 'c', 'v']).nullable().optional(),
        tolerances: z.array(featureTolerance).max(200).optional(),
        ra_um: z.number().positive().nullable().optional(),
        finish: z.string().nullable().optional(),
        revision: z.string().nullable().optional(),
      },
    },
    (a) => run({ type: 'module.tolerances', id: a.moduleId, tolerance: a.tolerance, tolerances: a.tolerances, ra_um: a.ra_um, finish: a.finish, revision: a.revision }),
  );

  tool(
    'get_drawing',
    {
      description:
        'The manufacturing drawing of a solid part, as data: its title block (material, process, general tolerance, surface, mass, scale, revision), the views of the sheet and where the section is cut, the overall sizes with what the general tolerance allows on each, and every hole and round boss — grouped by kind, with diameter, depth or "through", its fit and the limits that follow from it (mm), and the place of each one in the view that shows it as a circle and in the part\'s own frame. "warnings" lists what the sheet could not show or apply (a tolerance that matches no feature, a hole square to no view). ' +
        'Read it before set_tolerances to see which holes there are, and after it to check what the drawing now says. The sheet itself is written with export_drawing. Views follow the project\'s projection method (set_project_info "projection").',
      input: { moduleId: z.string() },
    },
    (a) => settleWithin(drawings.drawing(a.moduleId).then((d) => d.data), 'Drawing the part', 'get_drawing again'),
  );

  tool(
    'export_drawing',
    {
      description:
        'Write the manufacturing drawing of a made part as a file: one A3 sheet with the main view, the views beside it, a section through its most important hole, an isometric view, overall dimensions, a table of every hole with its tolerance, notes and the title block. "pdf" to print or send to a workshop, "svg" to look at, "dxf" for CAD. Without a moduleId, a sheet is written for every made part the robot uses. The files go to Robot Studio\'s exports folder; the paths are returned, with the warnings of each sheet. ' +
        'For the flat outline a laser cuts, use export_part with format "dxf" instead.',
      write: true,
      input: { moduleId: z.string().optional().describe('Leave out for every made part of the robot'), format: z.enum(['pdf', 'svg', 'dxf']) },
    },
    (a) => {
      const all = async () => {
        const sheets = [];
        for (const def of drawings.madeParts()) sheets.push(await drawings.export(def.id, a.format));
        return { format: a.format, sheets };
      };
      return settleWithin<unknown>(a.moduleId ? drawings.export(a.moduleId, a.format) : all(), 'Writing the drawings', 'export_drawing again');
    },
  );
}
