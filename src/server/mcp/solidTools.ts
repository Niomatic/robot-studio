import { z } from 'zod';
import { TEMPLATE_MATERIALS } from '@core/templates';
import { CATEGORY_LABEL, PROCESS_LABEL, type Category, type ManufacturingProcess } from '@core/types';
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
]);

const edges = z
  .object({ direction: z.enum(['X', 'Y', 'Z']).optional(), plane: plane.optional(), at: z.number().optional(), near: vec3.optional() })
  .optional()
  .describe('Which edges: along an axis, lying in a plane (plane + at), and/or passing through a point (near). Omit for all edges.');

const feature = z.discriminatedUnion('op', [
  z.object({ op: z.literal('box'), size: vec3, center: vec3.optional().describe('Default: the origin'), mode }),
  z.object({ op: z.literal('cylinder'), radius: z.number(), height: z.number(), base: vec3.optional().describe('Centre of the starting face'), axis: vec3.optional().describe('Default +Z'), mode }),
  z.object({ op: z.literal('extrude'), sketch, height: z.number(), plane: plane.optional().describe('Default XY'), offset: z.number().optional().describe('Position of the sketch along the plane normal'), mode }),
  z.object({ op: z.literal('revolve'), sketch: sketch.describe('Drawn in XZ: x = radius, y = height'), angle: z.number().optional(), mode }),
  z.object({ op: z.literal('hole'), diameter: z.number(), at: vec3, axis: vec3.optional().describe('Drilling direction, default −Z'), depth: z.number().optional().describe('Omit for a through hole') }),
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
  const { store, solids } = ctx;

  tool(
    'create_solid_part',
    {
      description:
        'Design a custom part as real solid geometry (Open CASCADE B-rep): a list of features replayed in order onto one body. ' +
        'Shapes — box (centred on center), cylinder (from base along axis), extrude (a rect / circle / polygon sketch pulled along the plane normal: XY → +Z, XZ → +Y, YZ → +X), revolve (sketch in XZ turned about Z), step — add to the body, or cut from / intersect with it via mode. ' +
        'Then hole, fillet, chamfer, shell, translate, rotate act on the body. Units mm and degrees. ' +
        'Returns the measured volume, bounds, centre of mass and mass. Reuse a moduleId to edit the part; all its instances update. Give ports so it can be mated. ' +
        'Example: [{"op":"box","size":[60,40,8],"center":[0,0,4]},{"op":"fillet","radius":4,"edges":{"direction":"Z"}},{"op":"hole","diameter":5,"at":[20,0,8]}]',
      write: true,
      input: {
        name: z.string(),
        features: z.array(feature).min(1),
        moduleId: z.string().optional(),
        material: z.string().optional().describe('pla (default), petg, aluminium, steel, acrylic, plywood'),
        process: z.enum(processes).optional().describe('Default: the usual process for the material'),
        fill: z.number().gt(0).max(1).optional().describe('Share of the volume that is material, for a 3D print with infill (e.g. 0.6); the mass is scaled by it. Default 1 = solid'),
        category: z.enum(categories).optional().describe('Default "custom"'),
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
        ...(a.description ? { description: a.description } : {}),
        tags: ['custom', 'solid', material.id],
        specs: { material: material.name },
        refPrefix: 'P',
        manufacturing: { process: a.process ?? material.process, material: material.name, ...(a.fill ? { fill: a.fill } : {}) },
        solid: { features: a.features, color: material.color },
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
        'Turn a STEP file on this computer (for example a manufacturer\'s model of a motor or bearing) into a module with its real shape, size and volume. Without process/material it counts as a standard part to buy. Give ports to make it mateable, and mass_g when you know it — vendor models are often solid dummies.',
      write: true,
      input: {
        path: z.string().describe('Absolute path of a .step / .stp file'),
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
      description: 'Write a solid part to a file for manufacturing: "step" (exact geometry — CNC, other CAD) or "stl" (mesh — 3D printing). The file goes to Robot Studio\'s exports folder; the path is returned.',
      write: true,
      input: { moduleId: z.string(), format: z.enum(['step', 'stl']) },
    },
    (a) => settleWithin(solids.export(a.moduleId, a.format), 'The export', 'export_part again'),
  );
}
