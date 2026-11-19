import type { Command, CommandOutcome } from '../commands';
import { boardById } from '../boards';
import { readDesignBlock, type DesignBlock } from '../designBlocks';
import { partWorldBounds, unionBounds } from '../geometry';
import { makeLookup } from '../project';
import { partSymbolLayout, SCH } from '../schematic';
import { projectForSchematicSheet, schematicSheetById } from '../schematicSheets';
import type { ModuleDef, ModuleLookup, PartInstance, PinRef, Project } from '../types';
import { applyNetCommand } from './nets';
import { copyOf } from './parts';
import { defOf } from './shared';

/**
 * A design block placed on a page (brief 166, S3f), as one Undo step: the modules it carries defined in the project — the same
 * module already there is used, a different one of that id is defined under an id of its own —, then `schematic.block.add` puts
 * its parts on the page with their connections. `at` is where the top-left of its symbols lands; right of the page's symbols when absent.
 */
export type DesignBlockCommand =
  | { type: 'schematic.block.place'; block: unknown; boardId?: string; sheetId?: string; at?: { x: number; y: number } }
  /** The second half of a placement, once every module of the block is in the project. */
  | { type: 'schematic.block.add'; block: DesignBlock; boardId?: string; sheetId?: string; at?: { x: number; y: number } };

type Result = Record<string, unknown>;

/** Two modules are the same when they say the same, wherever they were kept. */
const same = (a: ModuleDef | undefined, b: ModuleDef): boolean => {
  if (!a) return false;
  const { source: _a, ...left } = a, { source: _b, ...right } = b;
  return JSON.stringify(left) === JSON.stringify(right);
};

export function placeDesignBlock(project: Project, command: Extract<DesignBlockCommand, { type: 'schematic.block.place' }>, library: ModuleLookup, apply: (project: Project, command: Command, library: ModuleLookup) => CommandOutcome): CommandOutcome {
  const block = readDesignBlock(command.block);
  let p = project;
  const renamed = new Map<string, string>(), defined: string[] = [];
  for (const def of block.modules) {
    const own = p.customModules.find((item) => item.id === def.id);
    if (same(own, def) || !own && same(library(def.id), def)) continue;
    let id = def.id;
    if (own || library(def.id)) {
      let k = 2;
      while (p.customModules.some((item) => item.id === `${def.id}-${k}`) || library(`${def.id}-${k}`)) k++;
      id = `${def.id}-${k}`;
      renamed.set(def.id, id);
    }
    p = apply(p, { type: 'module.define', module: { ...def, id } } as Command, library).project;
    defined.push(id);
  }
  const lookup = makeLookup(p, library);
  const parts = block.parts.map((part) => ({ ...part, moduleId: renamed.get(part.moduleId) ?? part.moduleId }));
  const missing = [...new Set(parts.filter((part) => !lookup(part.moduleId)).map((part) => part.moduleId))];
  if (missing.length) throw new Error(`This block's ${missing.length === 1 ? 'part is' : 'parts are'} of ${missing.join(', ')}, which this project and the libraries here do not have.`);
  const added = apply(p, { type: 'schematic.block.add', block: { ...block, parts }, boardId: command.boardId, sheetId: command.sheetId, ...(command.at ? { at: command.at } : {}) }, library);
  return { project: added.project, result: { ...added.result, ...(defined.length ? { defined } : {}), ...(renamed.size ? { renamed: Object.fromEntries(renamed) } : {}) } };
}

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

/** The block's parts on the page, where it says, with the connections among them; its supplies joined by name. */
export function addDesignBlock(p: Project, cmd: Extract<DesignBlockCommand, { type: 'schematic.block.add' }>, lookup: ModuleLookup): Result {
  const block = cmd.block;
  const onto = { boardId: boardById(p, cmd.boardId).id, sheetId: schematicSheetById(p, cmd.boardId, cmd.sheetId).id };
  if (cmd.at && (!Number.isFinite(cmd.at.x) || !Number.isFinite(cmd.at.y) || Math.abs(cmd.at.x) > 1e5 || Math.abs(cmd.at.y) > 1e5)) throw new Error('at is a place on the sheet: finite x and y within ±100000.');
  // Where its top-left lands: where asked, else right of what the page draws.
  let origin = cmd.at && { x: snap(cmd.at.x), y: snap(cmd.at.y) };
  if (!origin) {
    const page = projectForSchematicSheet(p, onto.boardId, onto.sheetId);
    const boxes = page.parts.filter((part) => part.schematic).flatMap((part) => { const layout = partSymbolLayout(p, lookup, part); return layout ? [{ x1: part.schematic!.x + layout.bounds.x1, y0: part.schematic!.y + layout.bounds.y0 }] : []; });
    // Wires drawn by hand on the page count too: a block put beside them stays clear of their bends.
    const onPage = new Set(page.parts.map((part) => part.id));
    for (const wires of Object.values(p.schematicWires ?? {})) for (const wire of wires) if (onPage.has(wire.from.partId)) for (const [x, y] of wire.via) boxes.push({ x1: x, y0: y });
    origin = boxes.length ? { x: snap(Math.max(...boxes.map((box) => box.x1)) + 120), y: snap(Math.min(...boxes.map((box) => box.y0))) } : { x: 60, y: 40 };
  }
  // A block's coordinates are from the top-left of what it draws (designBlockOf): that corner lands at the origin.
  const dx = origin.x, dy = origin.y;
  // In 3D the parts stand in a row beside what the robot has, as a delivery waits beside the bench.
  let x = (unionBounds(p.parts.filter((part) => !part.route).map((part) => partWorldBounds(defOf(lookup, part.moduleId), part)))?.max[0] ?? 0) + 20;
  const copies = new Map<string, PartInstance>();
  for (const part of block.parts) {
    const def = defOf(lookup, part.moduleId);
    const box = unionBounds([partWorldBounds(def, { position: [0, 0, 0], rotation: [0, 0, 0] })]);
    const width = box ? box.max[0] - box.min[0] : 10;
    const src: PartInstance = { id: '', moduleId: part.moduleId, name: part.name, position: [x - (box?.min[0] ?? 0), 0, 0], rotation: [0, 0, 0], schematic: part.schematic };
    x += width + 10;
    const copy = copyOf(p, lookup, src, def, 0, onto, { x: part.schematic.x + dx, y: part.schematic.y + dy });
    if (part.schematic.noConnect?.length) copy.schematic!.noConnect = part.schematic.noConnect.filter((pin) => def.pins?.some((item) => item.id === pin));
    if (part.schematicAppearance) copy.schematicAppearance = structuredClone(part.schematicAppearance);
    copies.set(part.id, copy);
  }
  const placed = (ref: PinRef): PinRef => {
    const copy = copies.get(ref.partId)!;
    if (!defOf(lookup, copy.moduleId).pins?.some((pin) => pin.id === ref.pinId)) throw new Error(`${copy.moduleId} has no pin ${ref.pinId}: the block was saved from another version of it.`);
    return { partId: copy.id, pinId: ref.pinId };
  };
  const nets: string[] = [], joined: string[] = [], unjoined: string[] = [];
  for (const net of block.nets) {
    const pins = net.pins.map(placed);
    if (net.supply) {
      const supply = p.nets.find((item) => item.name === net.name);
      if (supply) { applyNetCommand(p, { type: 'net.connect', pins, net: supply.id }, lookup); joined.push(supply.name); continue; }
      if (pins.length < 2) { unjoined.push(`${pins[0].partId}.${pins[0].pinId} (${net.name})`); continue; }
    }
    const made = applyNetCommand(p, { type: 'net.connect', pins, ...(net.name ? { name: net.name } : {}) }, lookup);
    nets.push(String(made.net));
    if (net.wires?.length) p.schematicWires = { ...p.schematicWires, [String(made.netId)]: net.wires.map((wire) => ({ ...wire, from: placed(wire.from), to: placed(wire.to), via: wire.via.map(([vx, vy]) => [vx + dx, vy + dy] as [number, number]) })) };
  }
  return {
    block: block.id, ids: [...copies.values()].map((copy) => copy.id), parts: Object.fromEntries([...copies].map(([from, copy]) => [from, copy.id])),
    onto, at: [origin.x, origin.y], nets, ...(joined.length ? { joined: [...new Set(joined)] } : {}), ...(unjoined.length ? { unjoined } : {}),
  };
}
