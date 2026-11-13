import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { searchModules } from '@core/catalog';
import { buildBom, totalMass } from '@core/checks';
import { attachedParts, type Command } from '@core/commands';
import { boundsSize, footprintSize, geometryBounds, partWorldBounds } from '@core/geometry';
import { portWorld } from '@core/mate';
import { pcbPads, ratsnest } from '@core/pcb';
import { generatePinMap, pinAssignments, pinMapFileName } from '@core/pinmap';
import type { ToolInfo } from '@core/protocol';
import { TEMPLATES, TEMPLATE_MATERIALS, buildTemplateModule } from '@core/templates';
import { partsIn } from '@core/assembly';
import { CATEGORY_LABEL, PROCESS_LABEL, WORKSPACES, type Category, type ManufacturingProcess, type ModuleDef, type PinRef, type PortRef, type Workspace } from '@core/types';
import { countIssues } from '@core/diagnostics';
import type { ApprovalBroker } from './Approvals';
import type { DiagnosticsService } from './diagnostics/DiagnosticsService';
import type { JointSweepAnalyzer } from './diagnostics/JointSweepAnalyzer';
import type { PhysicsAnalyzer } from './diagnostics/PhysicsAnalyzer';
import type { FirmwareService } from './firmware/FirmwareService';
import { registerAssemblyTools } from './mcp/assemblyTools';
import { registerFirmwareTools } from './mcp/firmwareTools';
import { registerJointTools } from './mcp/jointTools';
import { registerMotionTools } from './mcp/motionTools';
import { registerSolidTools } from './mcp/solidTools';
import { SAMPLES, type SampleService } from './samples/SampleService';
import type { SolidService } from './solids/SolidService';
import type { ProjectStore } from './store';

/** Registers one MCP tool; shared by the per-domain tool files in ./mcp/. */
export type ToolRegistrar = <S extends z.ZodRawShape>(
  name: string,
  opts: { description: string; write?: boolean; input?: S },
  handler: (args: z.infer<z.ZodObject<S>>) => unknown | Promise<unknown>,
) => void;

export interface McpContext {
  store: ProjectStore;
  solids: SolidService;
  samples: SampleService;
  diagnostics: DiagnosticsService;
  travel: JointSweepAnalyzer;
  physics: PhysicsAnalyzer;
  firmware: FirmwareService;
  approvals: ApprovalBroker;
  version: string;
  /** Present when running inside the desktop app. */
  captureScreenshot?: (maxWidth: number, workspace?: string) => Promise<{ data: Buffer; mimeType: string }>;
}

const INSTRUCTIONS = `Robot Studio is a CAD/EDA environment for designing custom robots. You are operating the user's live project: every change you make appears in their window immediately and can be undone.

Conventions
- Units are millimetres and degrees. The world is Z-up. Rotations are Euler XYZ.
- Part ids are reference designators (U1, M2, B3). Address pins as "PART.PIN" (U1.D13) and mechanical ports as "PART.PORT" (M1.shaft).
- Modules come from the catalog (search_catalog). A module carries specs, 3D geometry, electrical pins and mechanical ports.

Typical workflow
1. get_project to see what exists.
2. search_catalog → get_module to pick real parts and learn their pins/ports.
3. Structure the robot: create_assembly for each sub-assembly (body, leg, gripper …) and add_part with its assemblyId. Build one leg, then duplicate_assembly it and transform_assembly the copies into place.
   Position parts with mate_parts (preferred: it aligns ports exactly) or update_part.
   Where the robot moves, turn the mate into a joint with set_joint (limits, the servo that drives it); move_joints poses it and check_joint_travel shows where it would jam.
4. connect_pins to wire the electronics. Power and ground nets are named automatically.
5. write_firmware for controllers; get_pin_map shows the constants generated from the wiring.
6. build_firmware to compile it and fix what the compiler reports (get_toolchain / install_toolchain if the compiler is missing). upload_firmware flashes real hardware and needs the user's approval.
7. run_checks, fix what it reports, then capture_view to look at the result.

Design feedback
Robot Studio analyses the design after every change: electrical rules, and real interference between the solids of the parts. When a tool call of yours creates or fixes a problem, its answer carries "design_feedback" — new_issues (each with the parts involved and, for a collision, the shared volume and where it is), resolved, and the count of issues still open. Read it and correct the design before you go on; do not leave two parts occupying the same space.

Custom parts: create_parametric_part for plates, brackets, shafts, gears; define_module for anything else.`;

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const vec2 = z.tuple([z.number(), z.number()]);
const categories = Object.keys(CATEGORY_LABEL) as [Category, ...Category[]];
const processes = Object.keys(PROCESS_LABEL) as [ManufacturingProcess, ...ManufacturingProcess[]];

const shapeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('box'), size: vec3.describe('[x, y, z] size in mm') }),
  z.object({ type: z.literal('cylinder'), radius: z.number(), height: z.number(), radiusTop: z.number().optional().describe('Set for a cone/taper') }),
  z.object({ type: z.literal('tube'), outerRadius: z.number(), innerRadius: z.number(), height: z.number() }),
  z.object({ type: z.literal('sphere'), radius: z.number() }),
  z.object({
    type: z.literal('extrude'),
    points: z.array(vec2).describe('Closed XY outline, counter-clockwise'),
    height: z.number(),
    circles: z.array(vec3).optional().describe('Round through-holes as [x, y, radius]'),
    holes: z.array(z.array(vec2)).optional().describe('Polygonal through-holes'),
  }),
]);

const moduleSchema = z.object({
  id: z.string().describe('Unique id, lowercase, e.g. "custom.gripper-jaw"'),
  name: z.string(),
  category: z.enum(categories).optional().describe('Defaults to "custom"'),
  subcategory: z.string().optional(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  specs: z.record(z.string(), z.union([z.number(), z.string()])).optional().describe('Datasheet values, e.g. {"bore_mm": 8}'),
  mass_g: z.number().optional(),
  geometry: z.object({
    primitives: z.array(
      z.object({
        shape: shapeSchema,
        position: vec3.optional().describe('Centre of the primitive, mm'),
        rotation: vec3.optional().describe('Euler XYZ degrees'),
        color: z.string().optional().describe('"#rrggbb"'),
        material: z.enum(['metal', 'plastic', 'rubber', 'pcb']).optional(),
      }),
    ),
  }),
  pins: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().optional(),
        kind: z.enum(['power_in', 'power_out', 'ground', 'io', 'input', 'output', 'passive']),
        functions: z.array(z.string()).optional(),
        gpio: z.string().optional().describe('Firmware pin token, e.g. "13" or "A0"'),
        voltage: z.number().optional().describe('Output voltage of a power_out pin'),
        vmin: z.number().optional(),
        vmax: z.number().optional(),
        side: z.enum(['left', 'right']).optional(),
        pos: vec2.optional().describe('Pad position in the footprint, mm, +Y up'),
      }),
    )
    .optional(),
  ports: z
    .array(
      z.object({
        id: z.string(),
        kind: z.enum(['shaft', 'bore', 'face', 'hole', 'axis']),
        position: vec3,
        axis: vec3.describe('Outward direction'),
        diameter: z.number().optional(),
        length: z.number().optional(),
        note: z.string().optional(),
      }),
    )
    .optional(),
  programmable: z.object({ platform: z.string(), fqbn: z.string().optional(), logicVoltage: z.number() }).optional(),
  manufacturing: z
    .object({ process: z.enum(processes), material: z.string().optional(), note: z.string().optional() })
    .optional()
    .describe('Give this for a custom part that has to be made; leave it out for a standard part that is bought'),
});

function parseRef(text: string, what: 'pin' | 'port'): { partId: string; name: string } {
  const i = text.indexOf('.');
  if (i <= 0 || i === text.length - 1) throw new Error(`"${text}" is not a valid ${what} reference. Use "PART.${what.toUpperCase()}", e.g. ${what === 'pin' ? '"U1.D13"' : '"M1.shaft"'}.`);
  return { partId: text.slice(0, i), name: text.slice(i + 1) };
}
const pinRef = (t: string): PinRef => {
  const r = parseRef(t, 'pin');
  return { partId: r.partId, pinId: r.name };
};
const portRef = (t: string): PortRef => {
  const r = parseRef(t, 'port');
  return { partId: r.partId, portId: r.name };
};

function moduleBrief(m: ModuleDef) {
  return {
    id: m.id,
    name: m.name,
    category: m.category,
    ...(m.subcategory ? { subcategory: m.subcategory } : {}),
    domain: m.domain,
    specs: m.specs,
    ...(m.pins?.length ? { pins: m.pins.length } : {}),
    ...(m.ports?.length ? { ports: m.ports.map((p) => p.id) } : {}),
    ...(m.source && m.source !== 'builtin' ? { source: m.source } : {}),
  };
}

type ToolResult = { content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[]; isError?: boolean };

/**
 * Builds a fresh MCP server bound to the store. The HTTP layer creates one per request
 * (stateless Streamable HTTP), so nothing here may keep per-connection state.
 */
export function createMcpServer(ctx: McpContext, registry?: ToolInfo[]): McpServer {
  const { store } = ctx;
  const server = new McpServer({ name: 'robot-studio', version: ctx.version }, { instructions: INSTRUCTIONS });

  const summarize = (args: Record<string, unknown>): string => {
    const parts: string[] = [];
    for (const [k, v] of Object.entries(args)) {
      if (v === undefined) continue;
      let s = typeof v === 'string' ? v : JSON.stringify(v);
      if (s.length > 60) s = `${s.slice(0, 57)}…`;
      parts.push(`${k}=${s}`);
    }
    return parts.join(' ').slice(0, 220);
  };

  function tool<S extends z.ZodRawShape>(
    name: string,
    opts: { description: string; write?: boolean; input?: S },
    handler: (args: z.infer<z.ZodObject<S>>) => unknown | Promise<unknown>,
  ): void {
    const write = opts.write ?? false;
    registry?.push({ name, description: opts.description.split('\n')[0], write });
    server.registerTool(
      name,
      { description: opts.description, inputSchema: (opts.input ?? {}) as S, annotations: { readOnlyHint: !write, openWorldHint: false } },
      (async (args: Record<string, unknown>): Promise<ToolResult> => {
        const t0 = Date.now();
        const revBefore = store.rev;
        try {
          const out = await handler(args as z.infer<z.ZodObject<S>>);
          store.log({ tool: name, summary: summarize(args ?? {}), write, ok: true, ms: Date.now() - t0 });
          if (out && typeof out === 'object' && 'content' in (out as object)) return out as ToolResult;
          // A change to the design is answered with what it did to the list of issues.
          if (store.rev !== revBefore && out && typeof out === 'object' && !Array.isArray(out)) {
            const feedback = await ctx.diagnostics.feedback();
            if (feedback.pending || feedback.new_issues || feedback.resolved) return { content: [{ type: 'text', text: JSON.stringify({ ...out, design_feedback: feedback }) }] };
          }
          return { content: [{ type: 'text', text: JSON.stringify(out) }] };
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          store.log({ tool: name, summary: summarize(args ?? {}), write, ok: false, ms: Date.now() - t0, error: message });
          return { isError: true, content: [{ type: 'text', text: message }] };
        }
      }) as never,
    );
  }

  const run = (cmd: Command) => store.dispatch(cmd, 'mcp');

  // ═════════════ Project ═════════════

  tool('get_project', { description: 'Overview of the live project: parts with poses, nets, mates, PCB and firmware summary, and open issues. Call this first.' }, () => {
    const p = store.project;
    const lookup = store.lookup;
    return {
      name: p.name,
      description: p.description,
      file: store.filePath,
      assemblies: p.assemblies.map((a) => ({ id: a.id, name: a.name, parent: a.parentId ?? null, parts: partsIn(p, a.id).length })),
      parts: p.parts.map((part) => {
        const def = lookup(part.moduleId);
        return { id: part.id, name: part.name, module: part.moduleId, category: def?.category, assembly: part.assemblyId ?? null, position: part.position, rotation: part.rotation };
      }),
      nets: p.nets.map((n) => ({ name: n.name, pins: n.nodes.map((nd) => `${nd.partId}.${nd.pinId}`) })),
      mates: p.mates.map((m) => ({ id: m.id, a: `${m.a.partId}.${m.a.portId}`, b: `${m.b.partId}.${m.b.portId}`, offset: m.offset, flip: m.flip, angle: m.angle, ...(m.joint ? { joint: m.joint } : {}) })),
      pcb: { width: p.pcb.width, height: p.pcb.height, placed: Object.keys(p.pcb.placements), traces: p.pcb.traces.length },
      firmware: p.firmware.map((f) => `${f.partId}:${f.path}`),
      customModules: p.customModules.map((m) => m.id),
      issues: { ...countIssues(ctx.diagnostics.state.issues), ...(ctx.diagnostics.state.pending ? { pending: true } : {}) },
    };
  });

  tool(
    'set_project_info',
    { description: 'Rename the project or set its description.', write: true, input: { name: z.string().optional(), description: z.string().optional() } },
    (a) => run({ type: 'project.meta', name: a.name, description: a.description }),
  );

  tool(
    'new_project',
    { description: 'Start an empty project in a new file. The current project stays saved on disk and can be reopened by the user.', write: true, input: { name: z.string().optional() } },
    (a) => ({ file: store.newProject(a.name, 'mcp'), name: store.project.name }),
  );

  tool(
    'open_sample',
    {
      description: `Open a sample robot as a new project (the current project stays saved on disk). Samples: ${SAMPLES.map((s) => `"${s.id}" — ${s.description}`).join(' ')} It is rebuilt from scratch each time, which takes a few seconds.`,
      write: true,
      input: { sample: z.string().optional().describe('Default "hexapod"') },
    },
    (a) => ctx.samples.open(a.sample ?? 'hexapod', 'mcp'),
  );

  tool('undo', { description: 'Undo the last change to the project (yours or the user\'s).', write: true }, () => ({ undone: store.undo('mcp') }));
  tool('redo', { description: 'Redo the last undone change.', write: true }, () => ({ redone: store.redo('mcp') }));

  // ═════════════ Catalog ═════════════

  tool(
    'search_catalog',
    {
      description:
        'Search the module catalog (built-in standard parts, the user library and this project\'s custom parts). Every word of the query must match the id, name, tags or specs. Examples: "608", "nema17", "stepper driver", "bore_mm 8".',
      input: {
        query: z.string().optional(),
        category: z.enum(categories).optional(),
        domain: z.enum(['mechanical', 'electronic', 'electromechanical']).optional(),
        limit: z.number().int().min(1).max(100).optional().describe('Default 25'),
      },
    },
    (a) => {
      const all = [...store.catalog, ...store.project.customModules];
      const hits = searchModules(all, a);
      const limit = a.limit ?? 25;
      const byCategory: Record<string, number> = {};
      for (const m of hits) byCategory[m.category] = (byCategory[m.category] ?? 0) + 1;
      return { total: hits.length, shown: Math.min(limit, hits.length), byCategory, modules: hits.slice(0, limit).map(moduleBrief) };
    },
  );

  tool(
    'get_module',
    {
      description: 'Full definition of a catalog module: specs, electrical pins (kind, voltage limits, functions), mechanical ports (position and axis in module space) and overall size.',
      input: { moduleId: z.string(), includeGeometry: z.boolean().optional().describe('Also return the 3D primitives (large)') },
    },
    (a) => {
      const def = store.lookup(a.moduleId);
      if (!def) throw new Error(`Module "${a.moduleId}" is not in the catalog. Use search_catalog to find valid ids.`);
      const { geometry, ...rest } = def;
      const b = geometryBounds(geometry);
      return { ...rest, bounds: b, size_mm: boundsSize(b).map((n) => Math.round(n * 100) / 100), footprint_mm: def.pins?.length ? footprintSize(def) : undefined, ...(a.includeGeometry ? { geometry } : {}) };
    },
  );

  tool(
    'define_module',
    {
      description:
        'Create or replace a custom module from primitives (box, cylinder, tube, sphere, extrude). Primitives are centred on their position; cylinder/tube/extrude run along local +Z. Give pins to make it electrical and ports to make it mateable. scope "project" keeps it in this project; "library" saves it for every project.',
      write: true,
      input: { module: moduleSchema, scope: z.enum(['project', 'library']).optional().describe('Default "project"'), place: z.boolean().optional().describe('Also add one instance to the assembly') },
    },
    (a) => {
      let out: Record<string, unknown>;
      if (a.scope === 'library') {
        const def = store.defineLibraryModule(a.module);
        out = { id: def.id, scope: 'library' };
      } else {
        out = { ...run({ type: 'module.define', module: a.module }), scope: 'project' };
      }
      if (a.place) out.part = run({ type: 'part.add', moduleId: a.module.id });
      return out;
    },
  );

  tool('list_templates', { description: 'Parametric mechanical part templates (plate, L-bracket, motor mount, disc, shaft, spacer, spur gear, wheel) with their parameters, ranges and available materials.' }, () => ({
    materials: TEMPLATE_MATERIALS.map((m) => ({ id: m.id, name: m.name })),
    templates: TEMPLATES.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      params: t.params.map((d) => ({ key: d.key, label: d.label, unit: d.unit, default: d.default, min: d.min, max: d.max })),
    })),
  }));

  tool(
    'create_parametric_part',
    {
      description: 'Generate a custom mechanical part from a template and (by default) place it in the assembly. Omitted parameters use the template defaults. Reuse the same moduleId to edit an existing custom part — all its instances update.',
      write: true,
      input: {
        template: z.string().describe('Template id from list_templates'),
        params: z.record(z.string(), z.number()).optional(),
        material: z.string().optional().describe('aluminium (default), steel, pla, petg, acrylic, plywood'),
        process: z.enum(processes).optional().describe('How it will be made; defaults to the usual process for the material (pla → 3d-print, aluminium → cnc …)'),
        name: z.string().optional(),
        moduleId: z.string().optional(),
        place: z.boolean().optional().describe('Default true'),
        assemblyId: z.string().optional().describe('Sub-assembly to place it in'),
      },
    },
    async (a) => {
      const def = buildTemplateModule({ template: a.template, params: a.params, material: a.material, process: a.process, name: a.name, id: a.moduleId });
      const exists = store.project.customModules.some((m) => m.id === def.id);
      const place = a.place !== false && !exists;
      const about = { params: def.parametric?.params, manufacturing: def.manufacturing, ports: def.ports?.map((p) => p.id) };
      // Templates with solid features go through the kernel, which measures the real volume and mass.
      if (def.solid) return { ...(await ctx.solids.defineModule(def, 'mcp', { place, assemblyId: a.assemblyId })), ...about };
      const defined = run({ type: 'module.define', module: def });
      return { moduleId: def.id, replaced: defined.replaced, mass_g: def.mass_g, ...about, ...(place ? { part: run({ type: 'part.add', moduleId: def.id, assemblyId: a.assemblyId }) } : {}) };
    },
  );

  registerSolidTools(tool, ctx);

  // ═════════════ Parts ═════════════

  tool(
    'add_part',
    {
      description: 'Place a catalog module in the assembly. Without a position the part is put on a free spot of the ground plane. Returns the new part id.',
      write: true,
      input: {
        moduleId: z.string(),
        name: z.string().optional(),
        position: vec3.optional().describe('[x, y, z] mm'),
        rotation: vec3.optional().describe('Euler XYZ degrees'),
        assemblyId: z.string().optional().describe('Sub-assembly the part belongs to (see create_assembly); omit for the robot\'s top level'),
      },
    },
    (a) => run({ type: 'part.add', moduleId: a.moduleId, name: a.name, position: a.position, rotation: a.rotation, assemblyId: a.assemblyId }),
  );

  registerAssemblyTools(tool, ctx, run);

  tool(
    'get_part',
    { description: 'Everything about one part: pose, world bounding box, each pin with its net, each mechanical port in WORLD coordinates, and what is mated to it.', input: { partId: z.string() } },
    (a) => {
      const p = store.project;
      const part = p.parts.find((x) => x.id === a.partId);
      if (!part) throw new Error(`Part "${a.partId}" does not exist. Parts: ${p.parts.map((x) => x.id).join(', ') || 'none'}.`);
      const def = store.lookup(part.moduleId);
      if (!def) throw new Error(`Module "${part.moduleId}" of ${part.id} is missing from the catalog.`);
      const netOf = (pinId: string) => p.nets.find((n) => n.nodes.some((nd) => nd.partId === part.id && nd.pinId === pinId));
      return {
        id: part.id,
        name: part.name,
        module: { id: def.id, name: def.name, category: def.category, specs: def.specs },
        position: part.position,
        rotation: part.rotation,
        worldBounds: partWorldBounds(def, part),
        pins: def.pins?.map((pin) => {
          const net = netOf(pin.id);
          return {
            id: pin.id,
            kind: pin.kind,
            ...(pin.functions ? { functions: pin.functions } : {}),
            ...(pin.voltage !== undefined ? { voltage: pin.voltage } : {}),
            ...(pin.vmin !== undefined ? { vmin: pin.vmin, vmax: pin.vmax } : {}),
            ...(net ? { net: net.name, connectedTo: net.nodes.filter((nd) => !(nd.partId === part.id && nd.pinId === pin.id)).map((nd) => `${nd.partId}.${nd.pinId}`) } : {}),
          };
        }),
        ports: def.ports?.map((port) => {
          const w = portWorld(part, port);
          const mates = p.mates.filter((m) => (m.a.partId === part.id && m.a.portId === port.id) || (m.b.partId === part.id && m.b.portId === port.id));
          return {
            id: port.id,
            kind: port.kind,
            worldPosition: w.position,
            worldAxis: w.axis,
            ...(port.diameter !== undefined ? { diameter: port.diameter } : {}),
            ...(port.length !== undefined ? { length: port.length } : {}),
            ...(port.note ? { note: port.note } : {}),
            ...(mates.length ? { mates: mates.map((m) => `${m.id}: ${m.a.partId}.${m.a.portId} ← ${m.b.partId}.${m.b.portId}`) } : {}),
          };
        }),
        attachedParts: attachedParts(p, part.id),
        firmware: p.firmware.filter((f) => f.partId === part.id).map((f) => f.path),
      };
    },
  );

  tool(
    'update_part',
    {
      description: 'Rename or move a part. Position/rotation are absolute world values; everything mated onto the part moves with it. A part that is itself mated onto another is held there and cannot be moved this way — the error says what to move instead (the part it is fixed to, or its joint with move_joints).',
      write: true,
      input: { partId: z.string(), name: z.string().optional(), position: vec3.optional(), rotation: vec3.optional(), moveAttached: z.boolean().optional() },
    },
    (a) => run({ type: 'part.update', id: a.partId, patch: { name: a.name, position: a.position, rotation: a.rotation }, moveAttached: a.moveAttached }),
  );

  tool(
    'remove_parts',
    { description: 'Delete parts. Their wiring, mates, PCB placement and firmware go with them.', write: true, input: { partIds: z.array(z.string()).min(1) } },
    (a) => run({ type: 'part.remove', ids: a.partIds }),
  );

  tool('duplicate_part', { description: 'Copy a part (same module and orientation, placed beside the original, not wired).', write: true, input: { partId: z.string() } }, (a) =>
    run({ type: 'part.duplicate', id: a.partId }),
  );

  // ═════════════ Mechanical mates ═════════════

  tool(
    'mate_parts',
    {
      description:
        'Attach part B to part A by bringing port b onto port a; B moves, A stays. Faces end up touching (axes opposed); a shaft goes into a hole; a bore is slid onto a shaft (axes aligned). offset slides B along a\'s axis (e.g. how far up the shaft), angle spins B about that axis, flip reverses B. Afterwards B follows A when A moves. Example: a="M1.shaft", b="B1.bore", offset=10.',
      write: true,
      input: {
        a: z.string().describe('Fixed port, "PART.PORT"'),
        b: z.string().describe('Port of the part that moves, "PART.PORT"'),
        offset: z.number().optional().describe('mm along a\'s axis, default 0'),
        angle: z.number().optional().describe('degrees about the axis, default 0'),
        flip: z.boolean().optional(),
      },
    },
    (a) => run({ type: 'mate.create', a: portRef(a.a), b: portRef(a.b), offset: a.offset, angle: a.angle, flip: a.flip }),
  );

  tool('remove_mate', { description: 'Remove a mate by id (parts stay where they are).', write: true, input: { mateId: z.string() } }, (a) => run({ type: 'mate.remove', id: a.mateId }));

  registerJointTools(tool, ctx, run);
  registerMotionTools(tool, ctx);

  // ═════════════ Wiring ═════════════

  tool(
    'connect_pins',
    {
      description:
        'Wire pins together into one net. Pins already on other nets pull those nets in. Pass net to add pins to an existing net (then one pin is enough), netName to name the result. Example: pins=["U1.D3","DRV1.STEP"].',
      write: true,
      input: { pins: z.array(z.string()).min(1).describe('"PART.PIN" references'), net: z.string().optional().describe('Existing net to extend'), netName: z.string().optional() },
    },
    (a) => run({ type: 'net.connect', pins: a.pins.map(pinRef), net: a.net, name: a.netName }),
  );

  tool('disconnect_pins', { description: 'Take pins off their nets. A net left with fewer than two pins disappears.', write: true, input: { pins: z.array(z.string()).min(1) } }, (a) =>
    run({ type: 'net.disconnect', pins: a.pins.map(pinRef) }),
  );

  tool('list_nets', { description: 'All nets with their pins.' }, () =>
    store.project.nets.map((n) => ({ id: n.id, name: n.name, pins: n.nodes.map((nd) => `${nd.partId}.${nd.pinId}`) })),
  );

  tool('rename_net', { description: 'Rename a net (by current name or id).', write: true, input: { net: z.string(), name: z.string() } }, (a) => run({ type: 'net.rename', net: a.net, name: a.name }));
  tool('remove_net', { description: 'Delete a whole net (by name or id).', write: true, input: { net: z.string() } }, (a) => run({ type: 'net.remove', net: a.net }));

  // ═════════════ Firmware ═════════════

  tool('list_firmware', { description: 'Programmable controllers in the project and their source files. The pin map file (pins.h / pins.py) is generated from the wiring.' }, () => {
    const p = store.project;
    return p.parts
      .map((part) => ({ part, def: store.lookup(part.moduleId) }))
      .filter((x) => x.def?.programmable)
      .map(({ part, def }) => ({
        partId: part.id,
        board: def!.name,
        platform: def!.programmable!.platform,
        fqbn: def!.programmable!.fqbn,
        logicVoltage: def!.programmable!.logicVoltage,
        files: p.firmware.filter((f) => f.partId === part.id).map((f) => f.path),
        generated: pinMapFileName(def!),
      }));
  });

  tool('read_firmware', { description: 'Read a firmware file of a controller. Reading pins.h / pins.py returns the generated pin map.', input: { partId: z.string(), path: z.string() } }, (a) => {
    const part = store.project.parts.find((x) => x.id === a.partId);
    const def = part && store.lookup(part.moduleId);
    if (!part || !def) throw new Error(`Part "${a.partId}" does not exist.`);
    if (a.path === pinMapFileName(def)) return { content: [{ type: 'text', text: generatePinMap(store.project, store.lookup, part.id) }] };
    const file = store.project.firmware.find((f) => f.partId === a.partId && f.path === a.path);
    if (!file) throw new Error(`File "${a.path}" does not exist on ${a.partId}. Files: ${store.project.firmware.filter((f) => f.partId === a.partId).map((f) => f.path).join(', ') || 'none'}.`);
    return { content: [{ type: 'text', text: file.content }] };
  });

  tool(
    'write_firmware',
    { description: 'Create or overwrite a firmware source file on a controller (e.g. "main.ino"). Use the constants from get_pin_map instead of hard-coded pin numbers.', write: true, input: { partId: z.string(), path: z.string(), content: z.string() } },
    (a) => run({ type: 'firmware.write', partId: a.partId, path: a.path, content: a.content }),
  );

  tool('delete_firmware', { description: 'Delete a firmware file.', write: true, input: { partId: z.string(), path: z.string() } }, (a) => run({ type: 'firmware.remove', partId: a.partId, path: a.path }));

  tool('get_pin_map', { description: 'For a controller: which GPIO pins are wired, to what, and the constant generated for each (the content of pins.h / pins.py).', input: { partId: z.string() } }, (a) => {
    const part = store.project.parts.find((x) => x.id === a.partId);
    const def = part && store.lookup(part.moduleId);
    if (!part || !def) throw new Error(`Part "${a.partId}" does not exist.`);
    if (!def.programmable) throw new Error(`${a.partId} (${def.name}) is not a programmable controller.`);
    return { file: pinMapFileName(def), assignments: pinAssignments(store.project, store.lookup, part.id), source: generatePinMap(store.project, store.lookup, part.id) };
  });

  registerFirmwareTools(tool, ctx, run);

  // ═════════════ PCB ═════════════

  tool('get_pcb', { description: 'The carrier board: outline, placed footprints, every pad position with its net, traces, and the connections still to route (ratsnest). Board coordinates are mm from the top-left corner, +Y down.' }, () => {
    const p = store.project;
    const lookup = store.lookup;
    const unplaced = p.parts.filter((part) => lookup(part.moduleId)?.pins?.length && !p.pcb.placements[part.id]).map((part) => part.id);
    return {
      board: { width: p.pcb.width, height: p.pcb.height },
      placements: Object.entries(p.pcb.placements).map(([partId, pl]) => {
        const def = lookup(p.parts.find((x) => x.id === partId)?.moduleId ?? '');
        return { partId, ...pl, footprint: def ? footprintSize(def) : undefined };
      }),
      unplaced,
      pads: pcbPads(p, lookup).map((pad) => ({ pad: `${pad.partId}.${pad.pinId}`, x: pad.x, y: pad.y, ...(pad.net ? { net: pad.net } : {}) })),
      traces: p.pcb.traces.map((t) => ({ id: t.id, net: p.nets.find((n) => n.id === t.netId)?.name, layer: t.layer, width: t.width, points: t.points })),
      unrouted: ratsnest(p, lookup).map((l) => ({ net: l.net, from: l.fromPad, to: l.toPad })),
    };
  });

  tool('set_pcb_board', { description: 'Set the board outline size in mm.', write: true, input: { width: z.number().optional(), height: z.number().optional() } }, (a) =>
    run({ type: 'pcb.board', width: a.width, height: a.height }),
  );

  tool(
    'place_on_pcb',
    {
      description: 'Place (or move) a part\'s footprint on the board. x, y is the footprint centre in mm from the top-left corner; rotation is counter-clockwise degrees.',
      write: true,
      input: { partId: z.string(), x: z.number(), y: z.number(), rotation: z.number().optional(), side: z.enum(['top', 'bottom']).optional() },
    },
    (a) => run({ type: 'pcb.place', partId: a.partId, x: a.x, y: a.y, rotation: a.rotation, side: a.side }),
  );

  tool('remove_from_pcb', { description: 'Take a part\'s footprint off the board.', write: true, input: { partId: z.string() } }, (a) => run({ type: 'pcb.unplace', partId: a.partId }));
  tool('autoplace_pcb', { description: 'Place every electrical part that is not on the board yet, in rows.', write: true }, () => run({ type: 'pcb.autoplace' }));

  tool(
    'add_pcb_trace',
    {
      description: 'Draw a copper trace for a net as a polyline of board points. Start and end on pad positions from get_pcb so the ratsnest line clears.',
      write: true,
      input: { net: z.string(), points: z.array(vec2).min(2), layer: z.enum(['top', 'bottom']).optional(), width: z.number().optional().describe('mm, default 0.5') },
    },
    (a) => run({ type: 'pcb.trace.add', net: a.net, points: a.points, layer: a.layer, width: a.width }),
  );

  tool(
    'remove_pcb_traces',
    { description: 'Remove traces: by ids, or all traces of a net, or (with neither) every trace on the board.', write: true, input: { ids: z.array(z.string()).optional(), net: z.string().optional() } },
    (a) => (a.ids?.length ? run({ type: 'pcb.trace.remove', ids: a.ids }) : run({ type: 'pcb.trace.clear', net: a.net })),
  );

  // ═════════════ Analysis ═════════════

  tool(
    'run_checks',
    {
      description:
        'Everything that is wrong with the design right now. Electrical: supply voltage vs pin limits, unpowered or ungrounded parts, conflicting outputs. Mechanical: shaft/bore fit of mates; real interference — parts whose solids occupy the same space, with the shared volume in mm³ and where it is (assembly.interference); joints that hit something inside their travel (joint.collision), found by moving every joint through its range; and physics — the robot is stood up in a simulation: does it fall (physics.falls), is a servo overloaded (physics.overload). Also unplaced PCB parts. "pending" means the analysis was still running: call again.',
    },
    async () => {
      const settled = await ctx.diagnostics.settled(40_000, true);
      const { issues } = ctx.diagnostics.state;
      return { ok: settled && !issues.some((i) => i.severity === 'error'), ...(settled ? {} : { pending: true }), count: issues.length, issues };
    },
  );

  tool(
    'get_diagnostic_log',
    {
      description: 'The log of design issues over time: for each change to the project (by you = "mcp", or by the user = "ui") which issues appeared and which were resolved. Use it to see what a series of edits broke or fixed.',
      input: { limit: z.number().int().min(1).max(200).optional().describe('Most recent entries to return, default 30') },
    },
    (a) => ({ pending: ctx.diagnostics.state.pending, open: countIssues(ctx.diagnostics.state.issues), log: ctx.diagnostics.state.log.slice(-(a.limit ?? 30)) }),
  );

  tool(
    'get_bom',
    {
      description: 'Bill of materials: standard parts to BUY and custom parts to MAKE (with process and material), with quantities, reference designators and mass. Give assemblyId for one sub-assembly only.',
      input: { assemblyId: z.string().optional() },
    },
    (a) => {
      if (a.assemblyId !== undefined && !store.project.assemblies.some((x) => x.id === a.assemblyId)) throw new Error(`Sub-assembly "${a.assemblyId}" does not exist.`);
      const lines = buildBom(store.project, store.lookup, a.assemblyId ?? null);
      const of = (sourcing: 'buy' | 'make') => lines.filter((l) => l.sourcing === sourcing);
      return { buy: of('buy'), make: of('make'), parts: lines.reduce((n, l) => n + l.quantity, 0), total_mass_g: totalMass(lines) };
    },
  );

  // ═════════════ The user's window ═════════════

  tool('get_ui_state', { description: 'What the user is looking at: the active workspace, the selected parts, and the sub-assembly the view is drilled into (focus). Use it to resolve "this part" / "the selected one".' }, () => store.ui);

  tool(
    'set_ui_state',
    {
      description: 'Direct the user\'s attention: switch workspace, select parts, and/or drill the view into one sub-assembly (focus; an empty string shows the whole robot again).',
      write: false,
      input: { workspace: z.enum(WORKSPACES as [Workspace, ...Workspace[]]).optional(), selection: z.array(z.string()).optional(), focus: z.string().optional().describe('Sub-assembly id, or "" for the whole robot') },
    },
    (a) => store.setUi({ workspace: a.workspace, selection: a.selection, ...(a.focus !== undefined ? { focus: a.focus || null } : {}) }, 'mcp'),
  );

  tool(
    'capture_view',
    {
      description: 'Screenshot of the Robot Studio window, so you can see the 3D assembly, schematic or PCB as the user sees it. Optionally switch workspace first; fit=true frames the whole robot (or the opened sub-assembly) in the 3D view before the shot.',
      input: {
        workspace: z.enum(WORKSPACES as [Workspace, ...Workspace[]]).optional(),
        fit: z.boolean().optional().describe('Frame everything in the 3D view first'),
        width: z.number().int().min(480).max(1920).optional().describe('Image width in px, default 1280'),
      },
    },
    async (a) => {
      if (!ctx.captureScreenshot) throw new Error('Screenshots need the Robot Studio desktop window, which is not available in this session.');
      if (a.workspace) store.setUi({ workspace: a.workspace }, 'mcp');
      if (a.fit) store.requestFit();
      const shot = await ctx.captureScreenshot(a.width ?? 1280, a.workspace);
      return { content: [{ type: 'image', data: shot.data.toString('base64'), mimeType: shot.mimeType }] };
    },
  );

  return server;
}

/** Names and one-line descriptions of every tool, for the UI. */
export function describeTools(ctx: McpContext): ToolInfo[] {
  const registry: ToolInfo[] = [];
  createMcpServer(ctx, registry);
  return registry;
}
