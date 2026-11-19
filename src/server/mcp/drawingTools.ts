import { z } from 'zod';
import type { Command } from '@core/commands';
import { THREAD_HELP } from '@core/drawing/thread';
import { FIT_HELP } from '@core/drawing/tolerance';
import { MAKING_OP, MAKING_OPS } from '@core/making';
import { PRINT_DOWNS, PRINT_PATTERNS } from '@core/printing';
import { TEMPLATE_MATERIALS } from '@core/templates';
import type { MakingOp, PrintDown, PrintPattern } from '@core/types';
import type { ToolRegistrar } from '../mcp';
import type { DrawingService } from '../solids/DrawingService';
import { settleWithin } from './settle';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

const featureRef = z.object({
  feature: z.enum(['hole', 'shaft']).describe('A hole (material around it) or a shaft / round boss'),
  diameter: z.number().positive().describe('Nominal diameter in mm, as the part is modelled: every round face of this kind and diameter is meant …'),
  near: vec3.optional().describe("… unless this is given: a point on the axis of the one that is meant, in the part's own frame (get_faces or get_drawing give the centres)"),
});

const featureTolerance = featureRef.extend({
  fit: z.string().optional().describe(`ISO 286 tolerance class: ${FIT_HELP}. Capital letters on a hole, small ones on a shaft`),
  limits: z.tuple([z.number(), z.number()]).optional().describe('Instead of a fit: [upper, lower] limit deviations in mm, e.g. [0.05, 0]'),
  ra_um: z.number().positive().optional().describe('Roughness of this surface, Ra in µm'),
  note: z.string().optional().describe('A few words for the maker, e.g. "press fit for F693ZZ"'),
  thread: z.string().optional().describe(`A thread on it: ${THREAD_HELP}. The feature is modelled at the thread's nominal diameter (an M3 hole is Ø3, so that its screw fits it without a clash); the drawing gives the tap drill`),
  thread_depth: z.number().positive().optional().describe('How far the thread runs, mm; left out: the whole length of the feature'),
});

/** MCP tools for how a made part is made, how exact it has to be, and for its manufacturing drawing. */
export function registerDrawingTools(tool: ToolRegistrar, drawings: DrawingService, run: (cmd: Command) => Record<string, unknown>): void {
  tool(
    'set_tolerances',
    {
      description:
        'Say how exact a made part has to be — what its manufacturing drawing then states. ' +
        'tolerance: the general class of ISO 2768-1 for every size without a tolerance of its own — "f" fine (±0.05 up to 6 mm, ±0.1 to 30, ±0.15 to 120), "m" medium (±0.1, ±0.2, ±0.3), "c" coarse (±0.2 to 3 mm, ±0.3 to 6, ±0.5 to 30, ±0.8 to 120), "v" very coarse. As a guide: machined parts m or f, laser-cut sheet m, FDM prints c. ' +
        'tolerances: what single holes and shafts have to be — a fit, limits or a thread ("thread":"M3": the hole table then says M3 and its tap drill) — found by what they are (kind, diameter and, to mean one of several, a point on its axis) — never by an index, so they survive an edit of the part; the list replaces the one before. ' +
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
    'set_making',
    {
      description:
        'Say how a made part is made — what a workshop reads on its drawing and in the build folder, and what the checks hold the part to. Every made part should say all of it; run_checks lists what one leaves unsaid (make.no_material, make.no_route, make.no_stock, make.thread_step …). ' +
        `material: a real grade. Known, with their densities: ${TEMPLATE_MATERIALS.map((m) => m.name).join(', ')} — another name is kept as written, but its mass is then unknown. ` +
        `stock: what it is cut from — form "sheet" [thickness], "rod" [diameter], "tube" [outer diameter, wall], "bar" [width, height] or "block" [x, y, z], sizes in mm. A laser-cut part must be as thick as its sheet. A printed part has none. ` +
        `steps: its route, in the order it is done; the list replaces the one before. The first step gives the part its shape and follows from its process (3d-print → print · laser-cut → laser · cnc → mill, turn or saw). Each step is { op, note, on }: ${MAKING_OPS.map((op) => `"${op}" — ${MAKING_OP[op].what}`).join('; ')}. ` +
        'note says what the step makes and what the maker has to know (for a finish: which; for a print only what its numbers do not say). on names the holes or shafts the step works on, found by what they are (feature, diameter and, to mean one of several, a point on its axis — as in set_tolerances; get_drawing lists them); a hole no step names is made with the part\'s shape. ' +
        'What a hole has to be — a fit, limits, a thread — is said with set_tolerances; a thread needs a "thread" step here. process changes how it is made as a whole. A field left out stays as it is; null clears it. ' +
        `print: a 3D-printed part's settings as numbers — what the slicer is told (slice_part) and what decides whether the part fits its printer: { down, layer_mm, walls, infill, pattern, supports, brim_mm }. down is the face that lies on the bed, as the direction of the part's own frame that points down: ${PRINT_DOWNS.map((d) => `"${d}"`).join(', ')} ("-z" is as modelled, "+z" upside down) — choose it for strength (layers run along what carries load), for the fewest overhangs, and so that it fits the bed; every printed part has to say it (make.print_face). layer_mm: layer height (0.2 is usual for a 0.4 mm nozzle). walls: perimeters (3–4 for a part that carries load). infill: 0–1 (0.2 light, 0.4 structural). pattern: ${PRINT_PATTERNS.join(', ')}. supports: "none", "bed" (only where an overhang is above the bed) or "everywhere" (also standing on the part) — say what the part really needs in that orientation. brim_mm: a brim for a small footprint. A setting left out is the printer profile's; settings are laid over the ones the part has, null clears one. ` +
        'Example, a plate cut from sheet with four tapped holes and a reamed bearing seat: {"moduleId":"custom.plate","material":"Aluminium 5052","stock":{"form":"sheet","size":[3]},"steps":[{"op":"laser","note":"outline and all holes"},{"op":"ream","on":[{"feature":"hole","diameter":8}]},{"op":"thread","on":[{"feature":"hole","diameter":3}]},{"op":"deburr"},{"op":"finish","note":"anodise black"}]}',
      write: true,
      input: {
        moduleId: z.string().describe('A custom part of this project'),
        process: z.enum(['3d-print', 'cnc', 'laser-cut', 'sheet-metal', 'other']).optional(),
        material: z.string().nullable().optional(),
        fill: z.number().gt(0).max(1).nullable().optional().describe('How much of a printed part\'s volume is material, 0–1: its mass follows'),
        note: z.string().nullable().optional().describe('Anything else the maker needs to know that is no step'),
        stock: z.object({ form: z.enum(['sheet', 'rod', 'tube', 'bar', 'block']), size: z.array(z.number().positive()).min(1).max(3), note: z.string().optional() }).nullable().optional(),
        steps: z.array(z.object({ op: z.enum(MAKING_OPS as [MakingOp, ...MakingOp[]]), note: z.string().optional(), on: z.array(featureRef).max(50).optional() })).max(40).nullable().optional(),
        print: z
          .object({
            down: z.enum(PRINT_DOWNS as [PrintDown, ...PrintDown[]]).nullable().optional(),
            layer_mm: z.number().positive().max(1).nullable().optional(),
            walls: z.number().int().min(1).max(20).nullable().optional(),
            infill: z.number().min(0).max(1).nullable().optional(),
            pattern: z.enum(PRINT_PATTERNS as [PrintPattern, ...PrintPattern[]]).nullable().optional(),
            supports: z.enum(['none', 'bed', 'everywhere']).nullable().optional(),
            brim_mm: z.number().min(0).max(30).nullable().optional(),
          })
          .strict()
          .nullable()
          .optional(),
      },
    },
    (a) => run({ type: 'module.making', id: a.moduleId, process: a.process, material: a.material, fill: a.fill, note: a.note, stock: a.stock, steps: a.steps, print: a.print }),
  );

  tool(
    'get_drawing',
    {
      description:
        'The manufacturing drawing of a solid part, as data: its title block (material, process, general tolerance, surface, mass, scale, revision), the views of the sheet and where the section is cut, the overall sizes with what the general tolerance allows on each, its stock and its route (how it is made, step by step, each step with the tags of the holes it works on), and every hole and round boss — grouped by kind, with its thread and tap drill when it has one, the step that makes it, with diameter, depth or "through", its fit and the limits that follow from it (mm), and the place of each one in the view that shows it as a circle and in the part\'s own frame. "warnings" lists what the sheet could not show or apply (a tolerance that matches no feature, a hole square to no view). ' +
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
