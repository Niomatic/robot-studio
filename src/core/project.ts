import { PART_GROUPS, isPartGroup } from './groups';
import { normalizeBoards } from './boards';
import { normalizeExtensions, pruneExtensions } from './extensions';
import { normalizeAiModels, pruneAiModels } from './ai/models';
import { normalizeAiDestinations, pruneAiDestinations } from './ai/destinations';
import { normalizeTrainingRuns } from './ai/training';
import { normalizeLearningTasks } from './ai/tasks';
import { normalizeAssemblySteps, pruneAssemblySteps } from './commands/assemblySteps';
import { normalizeSchematicSheets } from './schematicSheets';
import { normalizeSchematicAppearance } from './schematicAppearance';
import { normalizeSchematicOverview } from './schematicOverview';
import { normalizeSchematicWires } from './schematicWires';
import { normalizeTitleBlock } from './schematicFrame';
import { normalizeErcSettings } from './schematicErcSettings';
import { normalizeSymbolEdits, withSymbolEdit } from './schematicSymbolEdits';
import { normalizeSettings } from './settings';
import { normalizeAnnotations } from './annotations';
import { normalizeDriveBase } from './drivebase';
import { normalizeActuator } from './actuators';
import { normalizeSimulationSensors } from './sensors';
import { ELECTRICAL_ROLES, isElectricalRole } from './electricalRole';
import { isFiniteVec3 } from './math';
import { pruneRoutes } from './routes';
import { normalizeFeatures } from './solid';
import { normalizeManufacturing } from './making';
import { validateProjectCoverDataUrl } from './projectCover';
import { normalizePurchases } from './purchases';
import { normalizeCompute } from './compute';
import { normalizeSchematicSymbol, normalizeTurn } from './symbols';
import { normalizePcbFootprint } from './pcbFootprint';
import { libraryModule } from './library';
import {
  CATEGORY_LABEL,
  PROCESS_LABEL,
  PROJECT_FORMAT,
  type Assembly,
  type Category,
  type MechPort,
  type ModuleDef,
  type PartInstance,
  type ModuleLookup,
  type PinDef,
  type PinKind,
  type PortKind,
  type Pcb,
  type Primitive,
  type Project,
  type Shape,
} from './types';

export const newId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function createProject(name = 'Untitled robot'): Project {
  const now = new Date().toISOString();
  return {
    format: PROJECT_FORMAT,
    id: newId(),
    name,
    description: '',
    customModules: [],
    assemblies: [],
    parts: [],
    nets: [],
    mates: [],
    motions: [],
    controls: [],
    pcb: { width: 100, height: 80, placements: {}, traces: [], vias: [] },
    firmware: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Resolves module ids: project-local custom modules first, then the shared library, then the
 * parts of the standard libraries that are made rather than listed — a board component from its
 * id, a bearing from its row (core/library).
 */
export function makeLookup(project: Project, library: ModuleLookup): ModuleLookup {
  const local = new Map(project.customModules.map((m) => [m.id, m]));
  const found = (id: string) => local.get(id) ?? library(id) ?? libraryModule(id);
  // A box symbol drawn the project's way (brief 166, S3c): the same module, its pins on the sides chosen.
  const edits = project.symbolEdits;
  return edits ? (id) => { const def = found(id); return def && withSymbolEdit(def, edits[id]); } : found;
}

// ───────────────────────────── Module validation ─────────────────────────────

const PIN_KINDS: PinKind[] = ['power_in', 'power_out', 'ground', 'io', 'input', 'output', 'passive'];
const PORT_KINDS: PortKind[] = ['shaft', 'bore', 'face', 'hole', 'axis'];
const MATERIALS = ['metal', 'plastic', 'rubber', 'pcb', 'emissive'];
/** The most sub-components a symbol is drawn as (brief 166, S3g): a big chip's banks and blocks, with room to spare. */
export const MAX_UNITS = 32;

const num = (v: unknown, what: string, min = -Infinity): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${what} must be a finite number.`);
  if (v < min) throw new Error(`${what} must be ≥ ${min}.`);
  return v;
};

const pos = (v: unknown, what: string): number => {
  const n = num(v, what);
  if (n <= 0) throw new Error(`${what} must be greater than 0.`);
  return n;
};

function normalizeShape(s: any, where: string): Shape {
  if (!s || typeof s !== 'object') throw new Error(`${where}: shape is missing.`);
  switch (s.type) {
    case 'box':
      if (!isFiniteVec3(s.size) || s.size.some((n: number) => n <= 0)) throw new Error(`${where}: box.size must be [x, y, z] with positive numbers.`);
      return { type: 'box', size: s.size };
    case 'cylinder': {
      const out: Shape = { type: 'cylinder', radius: pos(s.radius, `${where}: cylinder.radius`), height: pos(s.height, `${where}: cylinder.height`) };
      if (s.radiusTop !== undefined) out.radiusTop = num(s.radiusTop, `${where}: cylinder.radiusTop`, 0);
      return out;
    }
    case 'tube': {
      const outer = pos(s.outerRadius, `${where}: tube.outerRadius`);
      const inner = num(s.innerRadius, `${where}: tube.innerRadius`, 0);
      if (inner >= outer) throw new Error(`${where}: tube.innerRadius must be smaller than outerRadius.`);
      return { type: 'tube', outerRadius: outer, innerRadius: inner, height: pos(s.height, `${where}: tube.height`) };
    }
    case 'sphere':
      return { type: 'sphere', radius: pos(s.radius, `${where}: sphere.radius`) };
    case 'extrude': {
      const isPt = (p: any) => Array.isArray(p) && p.length === 2 && p.every((n: any) => typeof n === 'number' && Number.isFinite(n));
      if (!Array.isArray(s.points) || s.points.length < 3 || !s.points.every(isPt)) throw new Error(`${where}: extrude.points must be at least three [x, y] points.`);
      const out: Shape = { type: 'extrude', points: s.points, height: pos(s.height, `${where}: extrude.height`) };
      if (s.circles !== undefined) {
        if (!Array.isArray(s.circles) || !s.circles.every((c: any) => isFiniteVec3(c) && c[2] > 0)) throw new Error(`${where}: extrude.circles must be [x, y, radius] triples.`);
        if (s.circles.length) out.circles = s.circles;
      }
      if (s.holes !== undefined) {
        if (!Array.isArray(s.holes) || !s.holes.every((h: any) => Array.isArray(h) && h.length >= 3 && h.every(isPt))) throw new Error(`${where}: extrude.holes must be polygons of [x, y] points.`);
        if (s.holes.length) out.holes = s.holes;
      }
      return out;
    }
    default:
      throw new Error(`${where}: unknown shape type "${s.type}". Use box, cylinder, tube, sphere or extrude.`);
  }
}

function normalizePrimitive(p: any, i: number): Primitive {
  const where = `geometry.primitives[${i}]`;
  const out: Primitive = { shape: normalizeShape(p?.shape, where) };
  if (p.position !== undefined) {
    if (!isFiniteVec3(p.position)) throw new Error(`${where}: position must be [x, y, z].`);
    out.position = p.position;
  }
  if (p.rotation !== undefined) {
    if (!isFiniteVec3(p.rotation)) throw new Error(`${where}: rotation must be [rx, ry, rz] in degrees.`);
    out.rotation = p.rotation;
  }
  if (p.color !== undefined) {
    if (typeof p.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(p.color)) throw new Error(`${where}: color must be a "#rrggbb" string.`);
    out.color = p.color;
  }
  if (p.material !== undefined) {
    if (!MATERIALS.includes(p.material)) throw new Error(`${where}: material must be one of ${MATERIALS.join(', ')}.`);
    out.material = p.material;
  }
  return out;
}

function normalizePins(list: any): PinDef[] {
  if (!Array.isArray(list)) throw new Error('pins must be an array.');
  const ids = new Set<string>();
  return list.map((p, i) => {
    const id = String(p?.id ?? p?.name ?? '');
    if (!/^[A-Za-z0-9_+\-]+$/.test(id)) throw new Error(`pins[${i}]: id "${id}" may only contain letters, digits, "_", "+" and "-".`);
    if (ids.has(id)) throw new Error(`pins[${i}]: duplicate pin id "${id}".`);
    ids.add(id);
    if (!PIN_KINDS.includes(p.kind)) throw new Error(`pins[${i}] (${id}): kind must be one of ${PIN_KINDS.join(', ')}.`);
    const out: PinDef = { id, name: String(p.name ?? id), kind: p.kind };
    if (Array.isArray(p.functions) && p.functions.length) out.functions = p.functions.map(String);
    if (p.gpio !== undefined) out.gpio = String(p.gpio);
    for (const k of ['voltage', 'vmin', 'vmax'] as const) if (p[k] !== undefined) out[k] = num(p[k], `pins[${i}].${k}`);
    if (p.unit !== undefined) out.unit = num(p.unit, `pins[${i}].unit`, 1);
    if (p.side === 'left' || p.side === 'right' || p.side === 'top' || p.side === 'bottom') out.side = p.side;
    if (Array.isArray(p.pos) && p.pos.length === 2 && p.pos.every((n: any) => Number.isFinite(n))) out.pos = [p.pos[0], p.pos[1]];
    return out;
  });
}

function normalizePorts(list: any): MechPort[] {
  if (!Array.isArray(list)) throw new Error('ports must be an array.');
  const ids = new Set<string>();
  return list.map((p, i) => {
    const id = String(p?.id ?? '');
    if (!/^[A-Za-z0-9_]+$/.test(id)) throw new Error(`ports[${i}]: id "${id}" may only contain letters, digits and "_".`);
    if (ids.has(id)) throw new Error(`ports[${i}]: duplicate port id "${id}".`);
    ids.add(id);
    if (!PORT_KINDS.includes(p.kind)) throw new Error(`ports[${i}] (${id}): kind must be one of ${PORT_KINDS.join(', ')}.`);
    if (!isFiniteVec3(p.position)) throw new Error(`ports[${i}] (${id}): position must be [x, y, z].`);
    if (!isFiniteVec3(p.axis) || Math.hypot(...(p.axis as number[])) < 1e-6) throw new Error(`ports[${i}] (${id}): axis must be a non-zero [x, y, z] direction.`);
    const len = Math.hypot(...(p.axis as number[]));
    const out: MechPort = { id, kind: p.kind, position: p.position, axis: [p.axis[0] / len, p.axis[1] / len, p.axis[2] / len] };
    if (p.diameter !== undefined) out.diameter = pos(p.diameter, `ports[${i}].diameter`);
    if (p.length !== undefined) out.length = pos(p.length, `ports[${i}].length`);
    if (p.note !== undefined) out.note = String(p.note);
    return out;
  });
}

/** Validates untrusted module data (MCP input, library files) and returns a clean ModuleDef. */
export function normalizeModule(raw: any, source: ModuleDef['source']): ModuleDef {
  if (!raw || typeof raw !== 'object') throw new Error('Module definition must be an object.');
  const id = String(raw.id ?? '');
  if (!/^[a-z0-9][a-z0-9._-]{1,79}$/.test(id)) throw new Error(`Module id "${id}" is invalid: use 2–80 lowercase letters, digits, ".", "_" or "-".`);
  const name = String(raw.name ?? '').trim();
  if (!name) throw new Error('Module name is required.');
  const category: Category = raw.category ?? 'custom';
  if (!(category in CATEGORY_LABEL)) throw new Error(`Unknown category "${category}". Use one of: ${Object.keys(CATEGORY_LABEL).join(', ')}.`);
  const prims = raw.geometry?.primitives;
  if (!Array.isArray(prims) || prims.length === 0) throw new Error('geometry.primitives must contain at least one primitive.');
  if (prims.length > 2000) throw new Error('geometry.primitives is limited to 2000 primitives.');

  const pins = raw.pins !== undefined ? normalizePins(raw.pins) : undefined;
  const ports = raw.ports !== undefined ? normalizePorts(raw.ports) : undefined;
  const domain = raw.domain ?? (pins?.length ? (ports?.length ? 'electromechanical' : 'electronic') : 'mechanical');
  if (!['mechanical', 'electronic', 'electromechanical'].includes(domain)) throw new Error(`Unknown domain "${domain}".`);

  const specs: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(raw.specs ?? {})) {
    if (typeof v === 'number' || typeof v === 'string') specs[k] = v;
  }

  const out: ModuleDef = {
    id,
    name,
    domain,
    category,
    specs,
    geometry: { primitives: prims.map(normalizePrimitive) },
    source,
  };
  for (const k of ['subcategory', 'description', 'manufacturer', 'standard', 'refPrefix'] as const) {
    if (raw[k] !== undefined) out[k] = String(raw[k]);
  }
  if (out.refPrefix && !/^[A-Z]{1,4}$/.test(out.refPrefix)) throw new Error('refPrefix must be 1–4 capital letters.');
  if (Array.isArray(raw.tags)) out.tags = raw.tags.map(String);
  if (raw.group !== undefined) {
    if (!isPartGroup(raw.group)) throw new Error(`group must be one of ${PART_GROUPS.join(', ')}.`);
    out.group = raw.group;
  }
  if (raw.mass_g !== undefined) out.mass_g = num(raw.mass_g, 'mass_g', 0);
  if (raw.actuator != null) out.actuator = normalizeActuator(raw.actuator);
  if (pins?.length) out.pins = pins;
  if (raw.schematicSymbol !== undefined) out.schematicSymbol = normalizeSchematicSymbol(raw.schematicSymbol, pins ?? []);
  // Its sub-components (brief 166, S3g): two or more names, each pin in one of them.
  if (raw.units !== undefined && pins?.length) {
    if (!Array.isArray(raw.units) || raw.units.length < 2 || raw.units.length > MAX_UNITS || raw.units.some((name: unknown) => typeof name !== 'string' || !name.trim() || name.length > 40)) throw new Error(`units names the sub-components of its symbol: 2 to ${MAX_UNITS} names of at most 40 characters.`);
    out.units = raw.units.map((name: string) => name.trim());
    for (const pin of pins) if (pin.unit !== undefined && (!Number.isInteger(pin.unit) || pin.unit < 1 || pin.unit > out.units!.length)) throw new Error(`Pin ${pin.id} is in sub-component ${pin.unit}: there are ${out.units!.length}.`);
  } else if (pins) for (const pin of pins) delete pin.unit;
  // The order a box lays its pins out in (brief 166, S3c/S3d): pins of the module only.
  if (Array.isArray(raw.schematicPinOrder) && pins?.length) out.schematicPinOrder = raw.schematicPinOrder.map(String).filter((id: string) => pins.some((pin) => pin.id === id));
  if (raw.electricalRole !== undefined) {
    if (!isElectricalRole(raw.electricalRole)) throw new Error(`electricalRole must be one of ${ELECTRICAL_ROLES.join(', ')}.`);
    if (!pins?.length) throw new Error('electricalRole requires declared electrical pins.');
    out.electricalRole = raw.electricalRole;
  }
  if (ports?.length) out.ports = ports;
  if (raw.footprint !== undefined) out.footprint = normalizePcbFootprint(raw.footprint, pins ?? []);
  if (raw.programmable) {
    out.programmable = {
      platform: String(raw.programmable.platform ?? 'arduino-avr'),
      logicVoltage: num(raw.programmable.logicVoltage ?? 5, 'programmable.logicVoltage'),
      ...(raw.programmable.fqbn ? { fqbn: String(raw.programmable.fqbn) } : {}),
      ...(['usb', 'programmer', 'on-device'].includes(raw.programmable.upload?.via) ? { upload: { via: raw.programmable.upload.via, note: String(raw.programmable.upload.note ?? '') } } : {}),
    };
  }
  if (raw.manufacturing) out.manufacturing = normalizeManufacturing(raw.manufacturing);
  // What a computer can carry (brief 217, L1): every figure checked, none made up.
  if (raw.compute !== undefined) out.compute = normalizeCompute(raw.compute);
  if (raw.solid) {
    const d = raw.solid.derived;
    if (raw.solid.material !== undefined && !MATERIALS.includes(raw.solid.material)) throw new Error('solid.material must be a supported display material.');
    // Derived data is only trusted when it is complete; otherwise the kernel recomputes it.
    const derived = d && typeof d.hash === 'string' && isFiniteVec3(d.bounds?.min) && isFiniteVec3(d.bounds?.max) && isFiniteVec3(d.centerOfMass) && Number.isFinite(d.volume_mm3);
    out.solid = {
      features: normalizeFeatures(raw.solid.features),
      ...(typeof raw.solid.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.solid.color) ? { color: raw.solid.color } : {}),
      ...(raw.solid.material !== undefined ? { material: raw.solid.material } : {}),
      ...(derived
        ? {
            derived: {
              hash: d.hash,
              bounds: d.bounds,
              volume_mm3: d.volume_mm3,
              centerOfMass: d.centerOfMass,
              ...(Array.isArray(d.inertia) && d.inertia.length === 6 && d.inertia.every(Number.isFinite) ? { inertia: d.inertia } : {}),
              triangles: Number(d.triangles) || 0,
            },
          }
        : {}),
    };
  }
  if (raw.parametric && typeof raw.parametric.template === 'string') {
    out.parametric = {
      template: raw.parametric.template,
      params: { ...(raw.parametric.params ?? {}) },
      ...(raw.parametric.material ? { material: String(raw.parametric.material) } : {}),
    };
  }
  // A board of the project as the robot has it (brief 181): which board, and the PCB it was made from.
  if (raw.board && typeof raw.board.id === 'string' && typeof raw.board.source === 'string') out.board = { id: raw.board.id, source: raw.board.source };
  return out;
}

// ───────────────────────────── Project loading ─────────────────────────────

/** Keeps well-formed sub-assemblies; a parent that is missing or would form a loop is dropped (the item moves to the top level). */
function normalizeAssemblies(raw: unknown): Assembly[] {
  if (!Array.isArray(raw)) return [];
  const list: Assembly[] = [];
  for (const a of raw) {
    if (!a || typeof a.id !== 'string' || list.some((x) => x.id === a.id)) continue;
    list.push({
      id: a.id,
      name: typeof a.name === 'string' && a.name.trim() ? a.name : a.id,
      ...(typeof a.parentId === 'string' ? { parentId: a.parentId } : {}),
      ...(typeof a.description === 'string' && a.description ? { description: a.description } : {}),
    });
  }
  for (const a of list) {
    const seen = new Set([a.id]);
    for (let cur: Assembly | undefined = a; cur?.parentId; cur = list.find((x) => x.id === cur!.parentId)) {
      if (seen.has(cur.parentId) || !list.some((x) => x.id === cur!.parentId)) {
        delete cur.parentId;
        break;
      }
      seen.add(cur.parentId);
    }
  }
  return list;
}

const OLD_WIRE_KINDS: Record<string, string> = {
  'cable.servo.3wire-22awg': 'wire.servo-lead.22awg',
  'cable.wire.silicone-14awg-pair': 'wire.pair.14awg',
  'cable.wire.silicone-18awg-pair': 'wire.pair.18awg',
  'cable.tube.pu-6x4': 'wire.tube.pu-6x4',
};

/** Accepts a parsed project file, fills in anything missing and drops dangling references. */
export function normalizeProject(raw: any): Project {
  if (!raw || typeof raw !== 'object') throw new Error('Not a Robot Studio project file.');
  if (typeof raw.format !== 'string' || !raw.format.startsWith('robot-studio/')) throw new Error('Not a Robot Studio project file (missing "format").');
  if (raw.pcb !== undefined) {
    if (!raw.pcb || typeof raw.pcb !== 'object' || Array.isArray(raw.pcb)) throw new Error('Project PCB must be an object.');
    for (const field of ['width', 'height']) if (raw.pcb[field] !== undefined && (typeof raw.pcb[field] !== 'number' || !Number.isFinite(raw.pcb[field]) || raw.pcb[field] < 5 || raw.pcb[field] > 1000)) throw new Error(`PCB ${field} must be 5–1000 mm.`);
    for (const field of ['traces', 'vias']) if (raw.pcb[field] !== undefined && !Array.isArray(raw.pcb[field])) throw new Error(`PCB ${field} must be a list; the saved copper was not changed.`);
    if (raw.pcb.placements !== undefined && (!raw.pcb.placements || typeof raw.pcb.placements !== 'object' || Array.isArray(raw.pcb.placements))) throw new Error('PCB placements must be an object; the saved footprints were not changed.');
  }
  const base = createProject(typeof raw.name === 'string' ? raw.name : 'Untitled robot');
  const extensions = normalizeExtensions(raw.extensions);
  const aiModels = normalizeAiModels(raw.aiModels);
  const aiDestinations = normalizeAiDestinations(raw.aiDestinations);
  const aiRuns = normalizeTrainingRuns(raw.aiRuns);
  const aiTasks = normalizeLearningTasks(raw.aiTasks);
  const assemblySteps = normalizeAssemblySteps(raw.assemblySteps);
  const purchases = normalizePurchases(raw.purchases);
  const driveBase = normalizeDriveBase(raw.driveBase);
  const sensors = normalizeSimulationSensors(raw.sensors);
  const p: Project = {
    ...base,
    id: typeof raw.id === 'string' ? raw.id : base.id,
    description: typeof raw.description === 'string' ? raw.description : '',
    ...(raw.coverImageDataUrl == null ? {} : { coverImageDataUrl: validateProjectCoverDataUrl(raw.coverImageDataUrl) }),
    customModules: Array.isArray(raw.customModules) ? raw.customModules.map((m: any) => normalizeModule(m, 'project')) : [],
    assemblies: normalizeAssemblies(raw.assemblies),
    parts: Array.isArray(raw.parts) ? raw.parts.filter((x: any) => x && typeof x.id === 'string' && typeof x.moduleId === 'string').map((part: PartInstance) => part.actuator === undefined ? part : { ...part, actuator: normalizeActuator(part.actuator) }) : [],
    nets: Array.isArray(raw.nets) ? raw.nets : [],
    mates: Array.isArray(raw.mates) ? raw.mates : [],
    motions: Array.isArray(raw.motions) ? raw.motions.filter((m: any) => m && typeof m.id === 'string' && Array.isArray(m.keyframes)) : [],
    controls: Array.isArray(raw.controls) ? raw.controls.filter((c: any) => c && typeof c.id === 'string' && (c.input === undefined || typeof c.input === 'string') && c.action && typeof c.action.kind === 'string') : [],
    ...(Array.isArray(raw.connections) ? { connections: raw.connections.filter((c: any) => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.kind === 'string') } : {}),
    ...(extensions.length ? { extensions } : {}),
    ...(aiModels.length ? { aiModels } : {}),
    ...(aiDestinations.length ? { aiDestinations } : {}),
    ...(aiRuns.length ? { aiRuns } : {}),
    ...(aiTasks.length ? { aiTasks } : {}),
    ...(assemblySteps.length ? { assemblySteps } : {}),
    ...(purchases.length ? { purchases } : {}),
    ...(driveBase ? { driveBase } : {}),
    ...(raw.fixedBase === true && !driveBase ? { fixedBase: true as const } : {}),
    ...(sensors.length ? { sensors } : {}),
    ...(raw.schematicAppearance !== undefined ? { schematicAppearance: structuredClone(raw.schematicAppearance) } : {}),
    ...(raw.schematicOverview !== undefined ? { schematicOverview: structuredClone(raw.schematicOverview) } : {}),
    ...(raw.schematicWires !== undefined ? { schematicWires: structuredClone(raw.schematicWires) } : {}),
    ...(raw.schematicLabels !== undefined ? { schematicLabels: structuredClone(raw.schematicLabels) } : {}),
    ...(normalizeTitleBlock(raw.titleBlock) ? { titleBlock: normalizeTitleBlock(raw.titleBlock) } : {}),
    ...(normalizeErcSettings(raw.ercSettings) ? { ercSettings: normalizeErcSettings(raw.ercSettings) } : {}),
    ...(normalizeSymbolEdits(raw.symbolEdits) ? { symbolEdits: normalizeSymbolEdits(raw.symbolEdits) } : {}),
    ...(normalizeSettings(raw.preferences, true) ? { preferences: normalizeSettings(raw.preferences, true) } : {}),
    ...(normalizeAnnotations(raw.annotations).length ? { annotations: normalizeAnnotations(raw.annotations) } : {}),
    pcb: {
      width: raw.pcb?.width ?? base.pcb.width,
      height: raw.pcb?.height ?? base.pcb.height,
      placements: raw.pcb?.placements && typeof raw.pcb.placements === 'object' ? raw.pcb.placements : {},
      traces: Array.isArray(raw.pcb?.traces) ? raw.pcb.traces : [],
      vias: Array.isArray(raw.pcb?.vias) ? raw.pcb.vias : [],
      ...(raw.pcb?.stackup !== undefined ? { stackup: structuredClone(raw.pcb.stackup) } : {}),
      ...(raw.pcb?.rules !== undefined ? { rules: structuredClone(raw.pcb.rules) } : {}),
      ...(raw.pcb?.holes !== undefined ? { holes: structuredClone(raw.pcb.holes) } : {}),
      ...(raw.pcb?.engineering !== undefined ? { engineering: structuredClone(raw.pcb.engineering) } : {}),
      ...(raw.pcb?.routing !== undefined ? { routing: structuredClone(raw.pcb.routing) } : {}),
      ...(raw.pcb?.netClasses !== undefined ? { netClasses: structuredClone(raw.pcb.netClasses) } : {}),
      ...(raw.pcb?.units !== undefined ? { units: raw.pcb.units } : {}),
      ...(raw.pcb?.zones !== undefined ? { zones: structuredClone(raw.pcb.zones) } : {}),
      ...(raw.pcb?.keepouts !== undefined ? { keepouts: structuredClone(raw.pcb.keepouts) } : {}),
      ...(raw.pcb?.zoneFill !== undefined ? { zoneFill: structuredClone(raw.pcb.zoneFill) } : {}),
      ...(raw.pcb?.regionRebuild === 'auto' ? { regionRebuild: 'auto' as const } : {}),
      ...(raw.pcb?.outline !== undefined ? { outline: structuredClone(raw.pcb.outline) } : {}),
      ...(raw.pcb?.teardrops !== undefined ? { teardrops: structuredClone(raw.pcb.teardrops) } : {}),
      ...(raw.pcb?.stitching !== undefined ? { stitching: structuredClone(raw.pcb.stitching) } : {}),
      ...(raw.pcb?.graphics !== undefined ? { graphics: structuredClone(raw.pcb.graphics) } : {}),
      ...(raw.pcb?.mask !== undefined ? { mask: structuredClone(raw.pcb.mask) } : {}),
      ...(raw.pcb?.padOverrides !== undefined ? { padOverrides: structuredClone(raw.pcb.padOverrides) } : {}),
      ...(raw.pcb?.scopedRules !== undefined ? { scopedRules: structuredClone(raw.pcb.scopedRules) } : {}),
    },
    firmware: Array.isArray(raw.firmware) ? raw.firmware : [],
    ...(raw.projection === 'first' || raw.projection === 'third' ? { projection: raw.projection } : {}),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : base.createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
  };
  const assemblyIds = new Set(p.assemblies.map((a) => a.id));
  for (const part of p.parts) {
    if (!isFiniteVec3(part.position)) part.position = [0, 0, 0];
    if (!isFiniteVec3(part.rotation)) part.rotation = [0, 0, 0];
    if (typeof part.name !== 'string') part.name = part.id;
    if (part.assemblyId !== undefined && !assemblyIds.has(part.assemblyId)) delete part.assemblyId;
    if (part.group !== undefined && !isPartGroup(part.group)) delete part.group;
    // A turn is a quarter turn or nothing (brief 138); whether the symbol can turn is the layout's to say.
    if (part.schematic && !normalizeTurn(part.schematic.rotation)) delete part.schematic.rotation;
    // A mirror is on or absent; no-connect flags are pin ids, each once (which pins exist is the module's to say).
    if (part.schematic && part.schematic.mirror !== true) delete part.schematic.mirror;
    if (part.schematic?.noConnect !== undefined) {
      const flags = Array.isArray(part.schematic.noConnect) ? [...new Set(part.schematic.noConnect.filter((pin: unknown) => typeof pin === 'string'))].sort() : [];
      if (flags.length) part.schematic.noConnect = flags; else delete part.schematic.noConnect;
    }
    // Where its sub-components stand: an offset from the first for each of the others, finite (brief 166, S3g).
    if (part.schematic?.units !== undefined) {
      const units = part.schematic.units as unknown;
      const kept = units && typeof units === 'object' && !Array.isArray(units) ? Object.entries(units as Record<string, { dx?: unknown; dy?: unknown }>).filter(([key, at]) => /^\d{1,2}$/.test(key) && Number(key) >= 2 && at && Number.isFinite(at.dx) && Number.isFinite(at.dy) && Math.abs(at.dx as number) <= 1e5 && Math.abs(at.dy as number) <= 1e5) : [];
      if (kept.length) part.schematic.units = Object.fromEntries(kept.map(([key, at]) => [key, { dx: at.dx as number, dy: at.dy as number }])); else delete part.schematic.units;
    }
    // A wire belongs to no sub-assembly (brief 58); its kinds were renamed the day they were made.
    if (part.route) {
      delete part.assemblyId;
      part.moduleId = OLD_WIRE_KINDS[part.moduleId] ?? part.moduleId;
      if (!(Number(part.length) > 0)) delete part.length;
    }
  }
  // A wire keeps the route points that still name a part; one left with fewer than two is dropped.
  pruneRoutes(p);
  const ids = new Set(p.parts.map((x) => x.id));
  p.nets = p.nets
    .map((n) => ({ ...n, nodes: (n.nodes ?? []).filter((nd) => ids.has(nd.partId)) }))
    .filter((n) => n.nodes.length >= 2);
  p.mates = p.mates.filter((m) => ids.has(m.a?.partId) && ids.has(m.b?.partId));
  // A joint that is not fully described (a hand-edited or older file) goes back to being a rigid mate.
  for (const m of p.mates) {
    const j = m.joint;
    if (!j) continue;
    const validTravel = j.type === 'continuous'
      ? j.min === undefined && j.max === undefined
      : (j.type === 'revolute' || j.type === 'prismatic') && Number.isFinite(j.min) && Number.isFinite(j.max);
    if (!validTravel || typeof j.name !== 'string' || !Number.isFinite(j.value)) delete m.joint;
    else if (j.transmission !== undefined && (typeof j.transmission !== 'string' || j.type !== 'prismatic')) delete j.transmission;
  }
  p.firmware = p.firmware.filter((f) => ids.has(f.partId));
  for (const k of Object.keys(p.pcb.placements)) if (!ids.has(k)) delete p.pcb.placements[k];
  for (const pcb of [p.pcb, ...(Array.isArray(raw.boards) ? raw.boards.map((board: { pcb?: Pcb }) => board?.pcb) : [])]) {
    // A part that is gone takes its pads' own mask and paste with it.
    if (pcb?.padOverrides && typeof pcb.padOverrides === 'object') for (const k of Object.keys(pcb.padOverrides)) if (!ids.has(k)) delete pcb.padOverrides[k];
  }
  const netIds = new Set(p.nets.map((n) => n.id));
  p.pcb.traces = p.pcb.traces.filter((t) => netIds.has(t.netId));
  normalizeBoards(p, raw.boards);
  normalizeSchematicSheets(p);
  normalizeSchematicAppearance(p);
  normalizeSchematicOverview(p);
  normalizeSchematicWires(p);
  pruneExtensions(p);
  pruneAiModels(p);
  pruneAiDestinations(p);
  pruneAssemblySteps(p);
  return p;
}
