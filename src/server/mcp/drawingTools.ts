import { z } from 'zod';
import type { Command } from '@core/commands';
import { THREAD_HELP } from '@core/drawing/thread';
import { FIT_HELP } from '@core/drawing/tolerance';
import { MAKING_OP, MAKING_OPS } from '@core/making';
import { PRINT_DOWNS, PRINT_PATTERNS } from '@core/printing';
import { TEMPLATE_MATERIALS } from '@core/templates';
import type { MakingOp, PrintDown, PrintPattern } from '@core/types';
import type { ToolRegistrar } from '../mcp';
import { PAPER_NAMES, SCALES, type PaperName } from '@core/drawing/layout';
import { FLAT_VIEWS, OPTIONAL_VIEWS, type FlatView, type OptionalView } from '@core/drawing/setup';
import type { DimensionSpec, DrawingService, PointRef } from '../solids/DrawingService';
import { makingGuideSchema } from './makingGuideSchema';
import { settleWithin } from './settle';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const vec2 = z.tuple([z.number(), z.number()]);
const pointRef = z
  .union([z.literal('datum'), z.object({ hole: z.string().describe('A hole by its tag ("A1"), its centre') }).strict(), vec2])
  .describe('A point of the view: "datum" (its corner 0), {"hole":"A1"} (that hole\'s centre), or [x, y] mm from the view\'s datum corner — snapped to the nearest corner, end, middle, centre or quarter point of what the view shows within 1 mm (get_drawing with "points" lists them)');
const dimensionText = {
  text: z.string().max(60).optional().describe('Written instead of the measured value'),
  prefix: z.string().max(12).optional().describe('Before the value, e.g. "4×"'),
  upper: z.number().optional().describe('Upper limit deviation, mm (with lower: "+0.1/−0.05"; equal and opposite: "±0.1")'),
  lower: z.number().optional(),
  fit: z.string().optional().describe('An ISO 286 class after the value, e.g. "H7"'),
  reference: z.boolean().optional().describe('A reference dimension, in brackets: not made to'),
};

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
  thread: z.string().optional().describe(`A thread on it: ${THREAD_HELP}. Use the nominal size as the reference diameter. The drawing gives the tap drill for an internal thread, or the cutting length on an external shaft.`),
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
        'note says what the step makes and what the maker has to know (for a finish: which; for a print only what its numbers do not say). on names the holes or shafts the step works on, found by what they are (feature, diameter and, to mean one of several, a point on its axis — as in set_tolerances; get_drawing lists them); a hole no step names is made with the part\'s shape. A bend step can include bend: {angle_deg, inside_radius_mm}; use the note to say where the bend lies. A part can use more than one process, e.g. laser then bend. A route records operations and dimensions; it does not compute a flat pattern. ' +
        'A route step can carry an illustrated guide. Use {kind:"standard",id} from list_making_guides or {kind:"custom",title,frames}. Either kind accepts details for phase-specific notes or images. Before replacing a route, read manufacturing.steps from get_module to preserve existing guides and images. To edit only one guide, use set_making_guide. ' +
        'What a hole has to be — a fit, limits, a thread — is said with set_tolerances; a thread needs a "thread" step here. process changes how it is made as a whole. A field left out stays as it is; null clears it. ' +
        `print: a 3D-printed part's settings as numbers — what the slicer is told (slice_part) and what decides whether the part fits its printer: { down, layer_mm, walls, infill, pattern, supports, brim_mm }. down is the face that lies on the bed, as the direction of the part's own frame that points down: ${PRINT_DOWNS.map((d) => `"${d}"`).join(', ')} ("-z" is as modelled, "+z" upside down) — choose it for strength (layers run along what carries load), for the fewest overhangs, and so that it fits the bed; every printed part has to say it (make.print_face). layer_mm: layer height (0.2 is usual for a 0.4 mm nozzle). walls: perimeters (3–4 for a part that carries load). infill: 0–1 (0.2 light, 0.4 structural). pattern: ${PRINT_PATTERNS.join(', ')}. supports: "none", "bed" (only where an overhang is above the bed) or "everywhere" (also standing on the part) — say what the part really needs in that orientation. brim_mm: a brim for a small footprint. A setting left out is the printer profile's; settings are laid over the ones the part has, null clears one. ` +
        'Example, a plate cut from sheet with four tapped holes and a reamed bearing seat: {"moduleId":"custom.plate","material":"Aluminium 5052","stock":{"form":"sheet","size":[3]},"steps":[{"op":"laser","note":"outline and all holes"},{"op":"ream","on":[{"feature":"hole","diameter":8}]},{"op":"thread","on":[{"feature":"hole","diameter":3}]},{"op":"deburr"},{"op":"finish","note":"anodise black"}]}',
      write: true,
      privateArgs: ['steps'],
      input: {
        moduleId: z.string().describe('A custom part of this project'),
        process: z.enum(['3d-print', 'cnc', 'laser-cut', 'sheet-metal', 'other']).optional(),
        material: z.string().nullable().optional(),
        fill: z.number().gt(0).max(1).nullable().optional().describe('How much of a printed part\'s volume is material, 0–1: its mass follows'),
        note: z.string().nullable().optional().describe('Anything else the maker needs to know that is no step'),
        stock: z.object({ form: z.enum(['sheet', 'rod', 'tube', 'bar', 'block']), size: z.array(z.number().positive()).min(1).max(3), note: z.string().optional() }).nullable().optional(),
        steps: z.array(z.object({
          op: z.enum(MAKING_OPS as [MakingOp, ...MakingOp[]]),
          note: z.string().optional(),
          on: z.array(featureRef).max(50).optional(),
          bend: z.object({ angle_deg: z.number().gt(-180).lt(180).optional(), inside_radius_mm: z.number().nonnegative().optional() }).optional(),
          guide: makingGuideSchema.optional(),
        })).max(40).nullable().optional(),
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
        'The manufacturing drawing of a solid part, as data — made by the drawing tool from its 3D solid (brief 211): never draw a part\'s 2D by hand. Its title block (material, process, general tolerance, surface, mass, scale, revision, drawn by), the paper, each view with where it stands and its datum corner, the overall sizes with what the general tolerance allows on each, its stock and its route (how it is made, step by step, each step with the tags of the holes it works on), and every hole and round boss — grouped by kind, with its thread and tap drill when it has one, the step that makes it, with diameter, depth or "through", its fit and the limits that follow from it (mm), and the place of each one from the datum corner of the view that shows it as a circle and in the part\'s own frame. ' +
        '"annotations": the dimensions the drawing gives itself, each with its key — an ordinate set to every face that steps the part and (when the holes are few) every hole centre, measured from the datum corner of each view; a call-out per group of holes; every radius and 45° chamfer; overall sizes. "holes_shown" says whether holes are dimensioned on the views or listed in the hole table. "items": the dimensions, notes and lines added by hand or by an agent, each with what it measures; "dangling" when the part changed under one. "coverage": what the drawing\'s own dimensions leave to the 3D model — faces at an angle: add an angle where it matters. "warnings": what the sheet could not show or apply. ' +
        'With "points": true, also the points of each view a dimension can stand on, as mm from its datum corner. Read it before set_tolerances to see which holes there are, after any change to check what the drawing says, and before add_drawing_dimension. The sheet itself is written with export_drawing. Views follow the project\'s projection method (set_project_info "projection").',
      input: { moduleId: z.string(), points: z.boolean().optional().describe('Also list the points of each view, mm from its datum corner (can be long)') },
    },
    (a) =>
      settleWithin(
        (async () => {
          const { data } = await drawings.drawing(a.moduleId);
          return a.points ? { ...data, points: await drawings.points(a.moduleId) } : data;
        })(),
        'Drawing the part',
        'get_drawing again',
      ),
  );

  tool(
    'set_drawing_sheet',
    {
      description:
        'Set up a made part\'s drawing sheet (brief 211): paper (' + PAPER_NAMES.join(', ') + ', landscape; A3 when not said), scale (a standard one: ' + SCALES.join(', ') + ' — left out, the largest that fits), views left out (hide: ' + OPTIONAL_VIEWS.join(', ') + '; the main view is always drawn), a view moved (at: {"plan":[x, y]} its lower-left corner on the sheet, mm from the sheet\'s lower-left; null puts it back), holes "dimensioned" on the views (ordinates and call-outs) or listed in a "table" (left out: chosen by how many there are), and who drew it (drawn). A field left out stays; null clears it. One step of the drawing\'s history. Check the result with get_drawing.',
      write: true,
      input: {
        moduleId: z.string(),
        paper: z.enum(PAPER_NAMES as [PaperName, ...PaperName[]]).nullable().optional(),
        scale: z.number().nullable().optional(),
        hide: z.array(z.enum(OPTIONAL_VIEWS as unknown as [OptionalView, ...OptionalView[]])).nullable().optional(),
        at: z.record(z.string(), vec2.nullable()).nullable().optional(),
        holes: z.enum(['dimensioned', 'table']).nullable().optional(),
        drawn: z.string().max(40).nullable().optional(),
      },
    },
    (a) => run({ type: 'drawing.sheet', id: a.moduleId, paper: a.paper, scale: a.scale, hide: a.hide, at: a.at, holes: a.holes, ...(a.drawn !== undefined ? { title: { drawn: a.drawn } } : {}) }),
  );

  tool(
    'add_drawing_dimension',
    {
      description:
        'Add a dimension to a made part\'s drawing, by what it measures (brief 211) — where the drawing\'s own dimensions do not say what a maker needs: a distance between two features, a diameter, a radius, an angle. The points are found on the view\'s geometry, so the dimension stands on the part and its value is measured from the solid (never typed): "distance" from → to, along "x", "y" or "aligned" (left out: along the larger of the two); "diameter" / "radius" of "circle" (a hole by its tag, or a point on or in a circle or arc); "angle" at "vertex" between the lines to "a" and "b". offset: how far the dimension line stands from "from", paper mm (left out: beside the part); for an angle, its arc\'s radius; leader: where a diameter\'s or radius\'s text stands, paper mm from the centre. A tolerance (upper / lower, or fit) and a prefix ("4×") go with the value; text replaces it. One step of the drawing\'s history; returns the item with its id and value. ' +
        'Example — the distance between two holes along X with a tolerance: {"moduleId":"custom.plate","view":"main","kind":"distance","from":{"hole":"A1"},"to":{"hole":"A2"},"upper":0.05,"lower":-0.05}',
      write: true,
      input: {
        moduleId: z.string(),
        view: z.enum(FLAT_VIEWS as unknown as [FlatView, ...FlatView[]]),
        kind: z.enum(['distance', 'diameter', 'radius', 'angle']),
        from: pointRef.optional(),
        to: pointRef.optional(),
        along: z.enum(['x', 'y', 'aligned']).optional(),
        circle: pointRef.optional(),
        vertex: pointRef.optional(),
        a: pointRef.optional(),
        b: pointRef.optional(),
        offset: z.number().optional(),
        leader: vec2.optional(),
        id: z.string().optional().describe('An id to give it, or of one to replace'),
        ...dimensionText,
      },
    },
    async (a) => {
      const { moduleId, ...spec } = a;
      const item = await drawings.dimensionItem(moduleId, spec as DimensionSpec);
      const done = run({ type: 'drawing.item', id: moduleId, item }) as { item: Parameters<DrawingService['valueOf']>[0] };
      return { ...done, value: drawings.valueOf(done.item) };
    },
  );

  tool(
    'set_drawing_item',
    {
      description:
        'Add or replace one item of a made part\'s drawing as it is kept (brief 211): a note, a line, a rectangle, a circle, a centre mark — or any dimension given by its own points. With the id of one it has, the item is replaced whole (get_drawing lists them); without one, it is added and its id made (D… dimensions, N… notes, C… centre marks, L… lines). Points of a view ("view") are in that view\'s own plane, mm of the part (get_drawing gives each view\'s corner: its datum is there); points of the sheet are mm from its lower-left corner. Kinds: ' +
        '{"kind":"note","at":[x,y] sheet,"text":"…","size":3.5,"bold":false,"leader":{"view":"main","p":[x,y]} or {"at":[x,y]}} · {"kind":"line"|"rect","a":[x,y],"b":[x,y]} sheet · {"kind":"circle","c":[x,y],"r":…} sheet · {"kind":"centre","view":…,"c":[x,y],"r":…} · {"kind":"distance","view":…,"a":…,"b":…,"along":"x"|"y"|"aligned","offset":…} · {"kind":"diameter"|"radius","view":…,"c":…,"r":…,"leader":[dx,dy]} · {"kind":"angle","view":…,"vertex":…,"a":…,"b":…,"radius":…}; dimensions also take text, prefix, upper, lower, fit, reference. Moving an item is replacing it with its points moved. One step of the drawing\'s history.',
      write: true,
      input: { moduleId: z.string(), item: z.record(z.string(), z.unknown()).describe('The item, with "kind" and, to replace one, its "id"') },
    },
    (a) => run({ type: 'drawing.item', id: a.moduleId, item: a.item }),
  );

  tool(
    'remove_drawing_items',
    {
      description: 'Remove items added to a made part\'s drawing, by id (get_drawing lists them). The drawing\'s own dimensions are not items: hide one with set_drawing_annotation. One step of the drawing\'s history.',
      write: true,
      input: { moduleId: z.string(), ids: z.array(z.string()).min(1) },
    },
    (a) => run({ type: 'drawing.remove', id: a.moduleId, items: a.ids }),
  );

  tool(
    'set_drawing_annotation',
    {
      description:
        'Hide, show again or move one of the dimensions a drawing gives itself, by its key (get_drawing "annotations"): an ordinate set ("ord:main:x"), an overall size ("size:main:x"), a call-out ("callout:A"), a radius ("radius:main:5"), a chamfer ("chamfer:plan:2"). moved: an ordinate set or a size is shifted by [dx, dy] paper mm; a call-out, radius or chamfer\'s text (its elbow) is put at [x, y] paper mm from its view\'s lower-left corner — "elbow" in the annotation says where it is now; null puts it back. One step of the drawing\'s history.',
      write: true,
      input: { moduleId: z.string(), key: z.string(), hidden: z.boolean().optional(), moved: vec2.nullable().optional() },
    },
    (a) => run({ type: 'drawing.annotation', id: a.moduleId, key: a.key, hidden: a.hidden, moved: a.moved }),
  );

  tool(
    'export_drawing',
    {
      description:
        'Write the manufacturing drawing of a made part as a file: one sheet (its paper and scale as set_drawing_sheet set them; A3 at the largest scale that fits otherwise) with the main view, the views beside it, a section through its most important hole, an isometric view, every size from the datum corner of each view, the holes called out or tabled with their tolerances, radii and chamfers, what was added by hand or by an agent, notes, how it is made, and the title block. "pdf" to print or send to a workshop, "svg" to look at, "dxf" for a CAD or CAM program. Without a moduleId, a sheet is written for every made part the robot uses. The files go to Robot Studio\'s exports folder; the paths are returned, with the warnings of each sheet. ' +
        'For the flat outline a laser cuts, use export_part with format "dxf" or "svg" instead. The person sees and edits the same drawing in its own window (open_window {"drawing": moduleId}).',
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
