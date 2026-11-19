import { AUTO_NET } from './commands/shared';
import { normalizeModule } from './project';
import { partSymbolLayout, SCH } from './schematic';
import { netPowerKind } from './schematicDrawing';
import type { SchematicWire } from './schematicWires';
import { validateSchematicAppearance, type SchematicAppearance } from './schematicAppearance';
import type { ModuleDef, ModuleLookup, PartInstance, PinRef, Project, Vec2 } from './types';

/**
 * A design block (brief 166, S3f): a piece of circuit saved to be placed again, in this project or another — as Altium's
 * snippets and KiCad's design blocks. It holds its symbols where they stand to each other (the top-left of them at 0, 0), the
 * connections among them with their drawn wires, the supplies its pins are on (by name: placed, they join the supply of that
 * name), and a copy of every module of its parts that a project need not have — the source project's own, and the person's
 * library's. A connection to a part that was not saved is left out. Part ids in a block are the designators they had.
 */
export interface DesignBlock {
  format: 1;
  id: string;
  name: string;
  description: string;
  savedAt: string;
  /** The project it was saved from, by name: what it says, not where it is. */
  from?: string;
  modules: ModuleDef[];
  parts: DesignBlockPart[];
  nets: DesignBlockNet[];
}
export interface DesignBlockPart {
  id: string;
  moduleId: string;
  name: string;
  schematic: { x: number; y: number; rotation?: 0 | 90 | 180 | 270; mirror?: true; noConnect?: string[]; units?: Record<string, { dx: number; dy: number }> };
  schematicAppearance?: SchematicAppearance;
}
export interface DesignBlockNet {
  /** Its name, where it had one of its own (an automatic N$… name is not kept). */
  name?: string;
  /** A supply or ground: placed, its pins join the net of this name, which is made when there is none. */
  supply?: true;
  pins: PinRef[];
  wires?: SchematicWire[];
}

export const DESIGN_BLOCK_FORMAT = 1;
export const MAX_BLOCK_PARTS = 500;
const MAX_BLOCK_NETS = 2000;

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

/** A block's id from its name: lowercase letters, digits and dashes. */
export const blockSlug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'block';

/** The modules a block carries: those a project of another computer may not have — the project's own, and the person's library's. */
function carried(project: Project, lookup: ModuleLookup, ids: Set<string>): ModuleDef[] {
  return [...ids].flatMap((id) => {
    const own = project.customModules.find((def) => def.id === id);
    if (own) return [structuredClone(own)];
    const def = lookup(id);
    return def?.source === 'library' ? [(({ source: _source, ...rest }) => structuredClone(rest) as ModuleDef)(def)] : [];
  });
}

/** The symbols named, as a design block: where they stand to each other, the connections among them, the supplies they are on. */
export function designBlockOf(project: Project, lookup: ModuleLookup, ids: string[], meta: { name: string; description?: string; id?: string; savedAt?: string }): DesignBlock {
  if (!Array.isArray(ids) || !ids.length) throw new Error('Name the symbols the block holds.');
  if (new Set(ids).size !== ids.length) throw new Error('A part is named twice.');
  if (ids.length > MAX_BLOCK_PARTS) throw new Error(`A block holds at most ${MAX_BLOCK_PARTS} parts.`);
  const name = meta.name?.trim();
  if (!name || name.length > 80) throw new Error('A block needs a name of at most 80 characters.');
  const sources: PartInstance[] = ids.map((id) => {
    const part = project.parts.find((item) => item.id === id);
    if (!part) throw new Error(`There is no part ${id}.`);
    if (part.route || !lookup(part.moduleId)?.pins?.length) throw new Error(`${id} has no symbol on the schematic: only parts with electrical pins go into a block.`);
    return part;
  });
  const at = (part: PartInstance) => part.schematic ?? { x: 0, y: 0 };
  // The top-left of what the block draws — its symbols' boxes and the bends of its drawn wires — is its 0, 0, on the grid.
  const inBlock = new Set(ids);
  const bends = project.nets.flatMap((net) => (project.schematicWires?.[net.id] ?? []).filter((wire) => inBlock.has(wire.from.partId) && inBlock.has(wire.to.partId)).flatMap((wire) => wire.via));
  const boxes = [...sources.map((part) => { const layout = partSymbolLayout(project, lookup, part); return { x: at(part).x + (layout?.bounds.x0 ?? 0), y: at(part).y + (layout?.bounds.y0 ?? 0) }; }), ...bends.map(([x, y]) => ({ x, y }))];
  const ox = snap(Math.min(...boxes.map((box) => box.x))), oy = snap(Math.min(...boxes.map((box) => box.y)));
  const parts: DesignBlockPart[] = sources.map((part) => {
    const s = at(part);
    return {
      id: part.id, moduleId: part.moduleId, name: part.name,
      schematic: { x: s.x - ox, y: s.y - oy, ...(s.rotation ? { rotation: s.rotation } : {}), ...(s.mirror ? { mirror: true as const } : {}), ...(s.noConnect?.length ? { noConnect: [...s.noConnect] } : {}), ...(s.units ? { units: structuredClone(s.units) } : {}) },
      ...(part.schematicAppearance ? { schematicAppearance: structuredClone(part.schematicAppearance) } : {}),
    };
  });
  const nets: DesignBlockNet[] = [];
  for (const net of project.nets) {
    const pins = net.nodes.filter((node) => inBlock.has(node.partId)).map((node) => ({ partId: node.partId, pinId: node.pinId }));
    if (!pins.length) continue;
    if (netPowerKind(project, lookup, net)) { nets.push({ name: net.name, supply: true, pins }); continue; }
    if (pins.length < 2) continue;
    const wires = (project.schematicWires?.[net.id] ?? []).filter((wire) => inBlock.has(wire.from.partId) && inBlock.has(wire.to.partId))
      .map((wire) => ({ ...structuredClone(wire), via: wire.via.map(([x, y]): Vec2 => [x - ox, y - oy]) }));
    nets.push({ ...(AUTO_NET.test(net.name) ? {} : { name: net.name }), pins, ...(wires.length ? { wires } : {}) });
  }
  return {
    format: DESIGN_BLOCK_FORMAT, id: meta.id ?? blockSlug(name), name, description: (meta.description ?? '').trim().slice(0, 1000),
    savedAt: meta.savedAt ?? new Date().toISOString(), from: project.name,
    modules: carried(project, lookup, new Set(sources.map((part) => part.moduleId))), parts, nets,
  };
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown, what: string): number => { if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e5) throw new Error(`${what} must be a finite number within ±100000.`); return v; };
const text = (v: unknown, what: string, max: number): string => { if (typeof v !== 'string' || v.length > max) throw new Error(`${what} must be text of at most ${max} characters.`); return v; };

/** A block as read from a file, an agent or a window: checked whole, its modules as define_module checks them; else refused with why. */
export function readDesignBlock(raw: unknown): DesignBlock {
  if (!record(raw)) throw new Error('A design block is an object.');
  if (raw.format !== DESIGN_BLOCK_FORMAT) throw new Error(`This design block is of format ${String(raw.format)}; this version reads format ${DESIGN_BLOCK_FORMAT}.`);
  const id = text(raw.id, 'Its id', 80);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error('A block\'s id is lowercase letters, digits and dashes.');
  const name = text(raw.name, 'Its name', 80).trim();
  if (!name) throw new Error('A block needs a name.');
  if (!Array.isArray(raw.parts) || !raw.parts.length || raw.parts.length > MAX_BLOCK_PARTS) throw new Error(`A block holds 1 to ${MAX_BLOCK_PARTS} parts.`);
  if (!Array.isArray(raw.nets) || raw.nets.length > MAX_BLOCK_NETS) throw new Error(`A block holds at most ${MAX_BLOCK_NETS} connections.`);
  if (!Array.isArray(raw.modules)) throw new Error('A block lists the modules it carries.');
  const modules = raw.modules.map((def) => normalizeModule(def, 'project'));
  const pinsOf = new Map<string, Set<string> | null>();
  const parts: DesignBlockPart[] = raw.parts.map((value, i) => {
    if (!record(value) || !record(value.schematic)) throw new Error(`Part ${i + 1} of the block is { id, moduleId, name, schematic }.`);
    const partId = text(value.id, `Part ${i + 1}'s id`, 32), moduleId = text(value.moduleId, `${partId}'s module`, 160);
    if (pinsOf.has(partId)) throw new Error(`The block has ${partId} twice.`);
    pinsOf.set(partId, null);
    const s = value.schematic;
    const rotation = s.rotation === undefined ? 0 : s.rotation;
    if (![0, 90, 180, 270].includes(rotation as number)) throw new Error(`${partId}'s turn is 0, 90, 180 or 270.`);
    const noConnect = Array.isArray(s.noConnect) ? [...new Set(s.noConnect.filter((pin): pin is string => typeof pin === 'string'))] : [];
    const units = record(s.units) ? Object.fromEntries(Object.entries(s.units).filter(([key, at]) => /^\d{1,2}$/.test(key) && record(at)).map(([key, at]) => [key, { dx: finite((at as Record<string, unknown>).dx, `${partId}'s sub-component ${key}`), dy: finite((at as Record<string, unknown>).dy, `${partId}'s sub-component ${key}`) }])) : {};
    return {
      id: partId, moduleId, name: text(value.name ?? partId, `${partId}'s name`, 120),
      schematic: { x: finite(s.x, `${partId}'s x`), y: finite(s.y, `${partId}'s y`), ...(rotation ? { rotation: rotation as 90 | 180 | 270 } : {}), ...(s.mirror === true ? { mirror: true as const } : {}), ...(noConnect.length ? { noConnect } : {}), ...(Object.keys(units).length ? { units } : {}) },
      ...(value.schematicAppearance !== undefined ? { schematicAppearance: validateSchematicAppearance(value.schematicAppearance) } : {}),
    };
  });
  const pin = (value: unknown, what: string): PinRef => {
    if (!record(value) || typeof value.partId !== 'string' || typeof value.pinId !== 'string' || !pinsOf.has(value.partId)) throw new Error(`${what} is a pin of a part of the block.`);
    return { partId: value.partId, pinId: value.pinId };
  };
  const nets: DesignBlockNet[] = raw.nets.map((value, i) => {
    if (!record(value) || !Array.isArray(value.pins) || !value.pins.length) throw new Error(`Connection ${i + 1} of the block lists its pins.`);
    const pins = value.pins.map((item, k) => pin(item, `Pin ${k + 1} of connection ${i + 1}`));
    const supply = value.supply === true;
    const name = value.name === undefined ? undefined : text(value.name, `Connection ${i + 1}'s name`, 64);
    if (supply && !name) throw new Error(`Connection ${i + 1} is a supply: it is joined by its name.`);
    if (!supply && pins.length < 2) throw new Error(`Connection ${i + 1} joins at least two pins.`);
    const wires = Array.isArray(value.wires) ? value.wires.map((wire, k): SchematicWire => {
      if (!record(wire) || !Array.isArray(wire.via)) throw new Error(`Wire ${k + 1} of connection ${i + 1} is { from, to, via }.`);
      return { from: pin(wire.from, 'A wire\'s start'), to: pin(wire.to, 'A wire\'s end'), via: wire.via.map((point) => { if (!Array.isArray(point)) throw new Error('A bend is [x, y].'); return [finite(point[0], 'A bend\'s x'), finite(point[1], 'A bend\'s y')] as Vec2; }), ...(wire.diagonal === true ? { diagonal: true as const } : {}) };
    }) : [];
    return { ...(name ? { name } : {}), ...(supply ? { supply: true as const } : {}), pins, ...(wires.length ? { wires } : {}) };
  });
  return {
    format: DESIGN_BLOCK_FORMAT, id, name, description: typeof raw.description === 'string' ? raw.description.slice(0, 1000) : '',
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '', ...(typeof raw.from === 'string' ? { from: raw.from.slice(0, 120) } : {}),
    modules, parts, nets,
  };
}

/** What a block holds, in a few words and numbers: for a list of blocks. */
export function blockSummary(block: DesignBlock): { id: string; name: string; description: string; savedAt: string; from?: string; parts: number; connections: number; supplies: string[]; carries: number } {
  return {
    id: block.id, name: block.name, description: block.description, savedAt: block.savedAt, ...(block.from ? { from: block.from } : {}),
    parts: block.parts.length, connections: block.nets.filter((net) => !net.supply).length,
    supplies: [...new Set(block.nets.filter((net) => net.supply).map((net) => net.name!))], carries: block.modules.length,
  };
}
