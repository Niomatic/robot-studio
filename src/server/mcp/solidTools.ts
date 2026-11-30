import { Vector3 } from 'three';
import { z } from 'zod';
import { PART_GROUPS } from '@core/groups';
import { poseMatrix, roundVec } from '@core/math';
import type { FaceInfo } from '@core/solid';
import { MAX_SPLINE_POINTS } from '@core/geometry2d/spline';
import { TEMPLATE_MATERIALS } from '@core/templates';
import { CATEGORY_LABEL, PROCESS_LABEL, type Category, type ManufacturingProcess, type PartGroup, type Vec3 } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

const vec2 = z.tuple([z.number(), z.number()]);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const plane = z.enum(['XY', 'XZ', 'YZ']);
const mode = z.enum(['add', 'cut', 'intersect']).optional().describe('How it meets the body so far; default add');

const sketch = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rect'), width: z.number(), height: z.number(), radius: z.number().optional().describe('Corner radius'), at: vec2.optional() }),
  z.object({ type: z.literal('circle'), radius: z.number(), at: vec2.optional() }),
  z.object({ type: z.literal('polygon'), points: z.array(vec2), at: vec2.optional() }),
  z.object({ type: z.literal('spline'), points: z.array(vec2).min(3).max(MAX_SPLINE_POINTS).describe('Ordered fit points of a closed cubic spline. Do not repeat the first point at the end.'), at: vec2.optional() }),
]);

const edges = z
  .object({ direction: z.enum(['X', 'Y', 'Z']).optional(), plane: plane.optional(), at: z.number().optional(), near: vec3.optional() })
  .optional()
  .describe('Which edges: along an axis, lying in a plane (plane + at), and/or passing through a point (near). Omit for all edges.');

const holeProfile = z.discriminatedUnion('type', [
  z.object({ type: z.literal('counterbore'), diameter: z.number().positive(), depth: z.number().positive() }),
  z.object({ type: z.literal('countersink'), diameter: z.number().positive(), angle: z.number().gt(0).lt(180).describe('Included angle, degrees') }),
  z.object({ type: z.literal('tapped'), thread: z.string().max(40), depth: z.number().positive().optional().describe('Thread depth, independent of the bore'), representation: z.enum(['tap-drill', 'modeled']).optional().describe('Cut the tabulated pilot or a physical right-hand 60° thread. Omit only for a legacy nominal-diameter bore.') }),
]).optional().describe('Counterbore or countersink starts at the entry face; a tapped hole uses its metric nominal diameter and adds a drawing callout.');

const feature = z.discriminatedUnion('op', [
  z.object({ op: z.literal('box'), size: vec3, center: vec3.optional().describe('Default: the origin'), mode }),
  z.object({ op: z.literal('cylinder'), radius: z.number(), height: z.number(), base: vec3.optional().describe('Centre of the starting face'), axis: vec3.optional().describe('Default +Z'), mode }),
  z.object({ op: z.literal('extrude'), sketch, height: z.number(), plane: plane.optional().describe('Default XY'), offset: z.number().optional().describe('Position of the sketch along the plane normal'), mode }),
  z.object({ op: z.literal('revolve'), sketch: sketch.describe('Drawn in XZ: x = radius, y = height'), angle: z.number().optional(), mode }),
  z.object({ op: z.literal('hole'), diameter: z.number(), at: vec3, axis: vec3.optional().describe('Drilling direction, default −Z'), depth: z.number().optional().describe('Omit for a through hole'), profile: holeProfile,
    entry: z.literal('face').optional().describe('Place at an actual face, drilling into material. Use for all new positioned holes.'),
    positions: z.array(z.object({ at: vec3, axis: vec3.optional() })).max(299).optional().describe('Additional entry points of the same feature. The primary drilling direction is inherited unless overridden.'),
    preset: z.object({ kind: z.enum(['clearance','counterbore','countersink','tapped']), size: z.string(), fit: z.enum(['fine','medium','coarse']).optional() }).optional().describe('Use list_hole_presets to resolve the matching reference dimensions.'),
  }),
  z.object({ op: z.literal('externalThread'), thread: z.string().max(40), at: vec3.describe('Center of the nominal-diameter shaft end'), axis: vec3.describe('Direction into the shaft'), length: z.number().positive(), representation: z.enum(['cosmetic','modeled']).optional().describe('Default cosmetic validates the shaft and adds the callout. Modeled cuts a right-hand 60° basic-profile helix.') }),
  z.object({ op: z.literal('fillet'), radius: z.number(), edges }),
  z.object({ op: z.literal('chamfer'), distance: z.number(), edges }),
  z.object({ op: z.literal('shell'), thickness: z.number(), open: plane.describe('Plane of the face left open'), at: z.number() }),
  z.object({ op: z.literal('translate'), by: vec3 }),
  z.object({ op: z.literal('rotate'), angle: z.number(), axis: vec3.optional(), about: vec3.optional() }),
  z.object({ op: z.literal('step'), asset: z.string(), mode }),
]);

const port = z.object({
  id: z.string(),
  kind: z.enum(['shaft', 'bore', 'face', 'hole', 'axis']),
  position: vec3,
  axis: vec3.describe('Outward direction'),
  diameter: z.number().optional(),
  length: z.number().optional(),
  note: z.string().optional(),
});

const categories = Object.keys(CATEGORY_LABEL) as [Category, ...Category[]];
const processes = Object.keys(PROCESS_LABEL) as [ManufacturingProcess, ...ManufacturingProcess[]];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'part';

/** MCP tools for parts with real solid geometry (Open CASCADE). */
export function registerSolidTools(tool: ToolRegistrar, ctx: McpContext): void {
  tool('get_geometry', {
    description: 'Get one immutable Open CASCADE geometry snapshot for any catalog or custom module. Its hash binds the exact display mesh, topology face/edge ranges and measured properties together. Read mesh bytes from /mesh/<hash>. Queries never modify module definitions or the saved project.',
    input: { moduleId: z.string().min(1), featureOwners: z.boolean().optional().describe('Include topology.faceOwners, the zero-based feature paths contributing to each final face. The first path is its primary pick target.') },
  }, (a) => settleWithin(ctx.solids.geometry(a.moduleId, a.featureOwners), 'Building the geometry snapshot', 'get_geometry again'));
  const { store, solids } = ctx;

  tool(
    'create_solid_part',
    {
      description:
        'Design a custom part as real solid geometry (Open CASCADE B-rep): a list of features replayed in order onto one body. ' +
        'Shapes — box (centred on center), cylinder (from base along axis), extrude (a rect / circle / polygon / spline sketch pulled along the plane normal: XY → +Z, XZ → +Y, YZ → +X), revolve (sketch in XZ turned about Z), step — add to the body, or cut from / intersect with it via mode. ' +
        'Then hole, externalThread, fillet, chamfer, shell, translate, rotate act on the body. Use list_hole_presets for standards and matching hole profiles. One hole specification can have multiple positions. Read get_faces for shaft rim centers. Modeled internal/external threads cut exportable right-hand basic-profile helices (up to 128 turns per position). Units mm and degrees. ' +
        'Returns the measured volume, bounds, centre of mass and mass. Reuse a moduleId to edit the part; all its instances update. Give ports so it can be mated. ' +
        'Example: [{"op":"box","size":[60,40,8],"center":[0,0,4]},{"op":"fillet","radius":4,"edges":{"direction":"Z"}},{"op":"hole","diameter":5,"at":[20,0,8]}]',
      write: true,
      input: {
        name: z.string(),
        features: z.array(feature).min(1),
        moduleId: z.string().optional(),
        material: z.string().optional().describe(`One of ${TEMPLATE_MATERIALS.map((m) => m.id).join(', ')}. Default: pla`),
        process: z.enum(processes).optional().describe('Default: the usual process for the material'),
        fill: z.number().gt(0).max(1).optional().describe('Share of the volume that is material, for a 3D print with infill (e.g. 0.6); the mass is scaled by it. Default 1 = solid'),
        category: z.enum(categories).optional().describe('Default "custom"'),
        group: z.enum(PART_GROUPS as [PartGroup, ...PartGroup[]]).optional().describe('Its standard group (see list_groups). Default: structure; say "cover" for a shell, a panel or a guard'),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('"#rrggbb". Default: the colour of the material'),
        displayMaterial: z.enum(['metal', 'plastic', 'rubber', 'pcb', 'emissive']).optional().describe('Optional display surface, separate from the fabrication material. emissive is a visible illuminated diffuser; it adds no scene lights.'),
        note: z.string().optional().describe('Anything the maker needs to know. How it is made step by step — its route, its stock — is said with set_making once it exists'),
        tolerance: z.enum(['f', 'm', 'c', 'v']).optional().describe('General tolerance of its drawing, ISO 2768-1: fine, medium, coarse, very coarse (see set_tolerances, which also puts fits on single holes). A part edited by its moduleId keeps the tolerances it has'),
        description: z.string().optional(),
        ports: z.array(port).optional(),
        place: z.boolean().optional().describe('Default true'),
        assemblyId: z.string().optional(),
      },
    },
    (a) => {
      const material = TEMPLATE_MATERIALS.find((m) => m.id === (a.material ?? 'pla'));
      if (!material) throw new Error(`Unknown material "${a.material}". Materials: ${TEMPLATE_MATERIALS.map((m) => m.id).join(', ')}.`);
      const module = {
        id: a.moduleId ?? `custom.${slug(a.name)}`.slice(0, 80),
        name: a.name,
        domain: 'mechanical',
        category: a.category ?? 'custom',
        subcategory: 'Custom · Solid',
        ...(a.group ? { group: a.group } : {}),
        ...(a.description ? { description: a.description } : {}),
        tags: ['custom', 'solid', material.id],
        specs: { material: material.name },
        refPrefix: 'P',
        manufacturing: { process: a.process ?? material.process, material: material.name, ...(a.note ? { note: a.note } : {}), ...(a.fill ? { fill: a.fill } : {}), ...(a.tolerance ? { tolerance: a.tolerance } : {}) },
        solid: { features: a.features, color: a.color ?? material.color, ...(a.displayMaterial ? { material: a.displayMaterial } : {}) },
        ...(a.ports?.length ? { ports: a.ports } : {}),
      };
      return settleWithin(solids.defineModule(module, 'mcp', { place: a.place !== false, assemblyId: a.assemblyId }), `Building ${a.name}`, 'get_project');
    },
  );

  tool('get_solid', { description: 'The feature list of a solid part, with what the kernel measured from it. Use it before editing a part with create_solid_part.', input: { moduleId: z.string() } }, (a) => {
    const def = store.lookup(a.moduleId);
    if (!def) throw new Error(`Module "${a.moduleId}" does not exist.`);
    if (!def.solid) throw new Error(`${def.name} is drawn from simple shapes; it has no solid features.`);
    return { moduleId: def.id, name: def.name, features: def.solid.features, measured: def.solid.derived ?? null, manufacturing: def.manufacturing ?? null, mass_g: def.mass_g ?? null, ports: def.ports?.map((p) => p.id) ?? [] };
  });

  tool(
    'import_step',
    {
      description:
        'Turn a STEP file on this computer (for example a manufacturer\'s model of a motor or bearing) — or an STL mesh, as open-source printed parts are often published — into a module with its real shape, size and volume. An STL becomes a faceted solid: its round holes are flat facets, so give its ports from the design\'s dimensions. Without process/material it counts as a standard part to buy. Give ports to make it mateable, and mass_g when you know it — vendor models are often solid dummies.',
      write: true,
      input: {
        path: z.string().describe('Absolute path of a .step / .stp file or an .stl mesh'),
        name: z.string().optional(),
        moduleId: z.string().optional(),
        category: z.enum(categories).optional(),
        mass_g: z.number().optional(),
        ports: z.array(port).optional(),
        place: z.boolean().optional().describe('Default true'),
        assemblyId: z.string().optional(),
      },
    },
    (a) =>
      settleWithin(
        solids.importStep(
          a.path,
          { ...(a.name ? { name: a.name } : {}), ...(a.moduleId ? { id: a.moduleId } : {}), ...(a.category ? { category: a.category } : {}), ...(a.mass_g !== undefined ? { mass_g: a.mass_g } : {}), ...(a.ports?.length ? { ports: a.ports } : {}) },
          'mcp',
          { place: a.place !== false, assemblyId: a.assemblyId },
        ),
        'The STEP import',
        'get_project',
      ),
  );

  tool(
    'export_part',
    {
      description:
        'Write a solid part to a file in the format its process is made from (brief 211; get_build_plan lists each made part\'s formats in the order its maker works from them): "step" (the exact solid — CAM for milling and turning, any CAD), "stl" (a mesh — any slicer), "3mf" (the mesh in millimetres, turned onto the bed as a printed part\'s print.down says — what PrusaSlicer, OrcaSlicer and Cura open first), "dxf" or "svg" (the flat outline a laser, water jet or router cuts a sheet part by: the section half-way through its thickness at 1 : 1, lines and arcs as such; the SVG in the 0.01 mm blue hairline laser services read as a cut; the answer warns when the part is more than its outline — a step, a pocket, a chamfer). A circuit board is no solid to make: its files are export_board_files. The file goes to Robot Studio\'s exports folder; the path is returned. The drawing with dimensions and tolerances is export_drawing.',
      write: true,
      input: { moduleId: z.string(), format: z.enum(['step', 'stl', '3mf', 'dxf', 'svg']) },
    },
    (a) => {
      if (a.format === 'step' || a.format === 'stl' || a.format === '3mf') return settleWithin(solids.export(a.moduleId, a.format), 'The export', 'export_part again');
      if (!ctx.drawings) throw new Error('Outlines are not available in this session.');
      return settleWithin(ctx.drawings.outline(a.moduleId, undefined, a.format), 'The export', 'export_part again');
    },
  );

  tool(
    'get_faces',
    {
      description:
        "The faces and edges of a part as the CAD kernel measures them: every flat face (a point in its middle, its outward normal, its area), every cylindrical face (the middle and direction of its axis, its radius, and whether it is a hole or a shaft / boss), and — with edges=true — every edge (length; centre and radius of round ones). Give a module id for the part's own frame, or a part id to get the same in world coordinates as the part stands in the robot. Use it to find where a hole or a mounting face really is before giving a part a port (create_solid_part / define_module \"ports\") or checking a fit.",
      input: {
        module: z.string().optional().describe("Module id — coordinates in the part's own frame"),
        part: z.string().optional().describe('Part id, e.g. "P3" — world coordinates'),
        kind: z.enum(['plane', 'cylinder', 'hole', 'shaft']).optional().describe('Only faces of this kind'),
        edges: z.boolean().optional().describe('Also list the edges (can be long)'),
      },
    },
    async (a) => {
      const part = a.part ? store.project.parts.find((p) => p.id === a.part) : undefined;
      if (a.part && !part) throw new Error(`Part "${a.part}" does not exist.`);
      const moduleId = part?.moduleId ?? a.module;
      if (!moduleId) throw new Error('Give a module id or a part id.');
      const found = await settleWithin(solids.topology(moduleId), 'Measuring the faces', 'get_faces again');
      if ('pending' in found) return found;
      const pose = part ? poseMatrix(part.position, part.rotation) : null;
      const point = (v: Vec3): Vec3 => (pose ? roundVec(new Vector3(...v).applyMatrix4(pose).toArray() as Vec3) : v);
      const direction = (v: Vec3): Vec3 => (pose ? roundVec(new Vector3(...v).transformDirection(pose).toArray() as Vec3) : v);
      const wanted = (f: FaceInfo) => !a.kind || (a.kind === 'plane' ? f.kind === 'plane' : f.kind === 'cylinder' && (a.kind === 'cylinder' || (a.kind === 'hole') === !!f.hole));
      return {
        module: moduleId,
        frame: part ? `world, as ${part.id} stands` : "the part's own",
        faces: found.faces.map((f, index) => ({ index, ...f, center: point(f.center), axis: direction(f.axis), ...(f.rims ? { rims: [point(f.rims[0]), point(f.rims[1])] as [Vec3, Vec3] } : {}) })).filter(wanted),
        ...(a.edges ? { edges: found.edges.map((e, index) => ({ index, ...e, start: point(e.start), end: point(e.end), ...(e.center ? { center: point(e.center) } : {}) })) } : { edge_count: found.edges.length }),
      };
    },
  );
}
