import { isBoxSymbol, readSymbolUnits, SYMBOL_SIDES, type SymbolEdit } from '../schematicSymbolEdits';
import { partSymbolLayout, SCH } from '../schematic';
import { applyNetCommand } from './nets';
import { partOf } from './shared';
import type { SymbolSide } from '../symbols';
import type { ModuleLookup, PinRef, Project } from '../types';

/**
 * How a module's box is drawn in this project (brief 166, S3c): every pin on its side — left, right, top or bottom — in the
 * order listed; null draws it the module's own way again. One Undo step; every symbol of that module follows.
 */
export type SchematicSymbolCommand = { type: 'schematic.symbol.set'; moduleId: string; pins: { id: string; side: SymbolSide }[] | null }
  /**
   * A module's sub-components as this project draws it (brief 166, S3g): their names and which one each pin is in (pins not named
   * are in the first). No names (or one) draws it as one box; null draws it as the module says. Every part of it follows, one step.
   */
  | { type: 'schematic.symbol.units'; moduleId: string; units: { names: string[]; of: Record<string, number> } | null }
  /**
   * One sub-component of a part moved on its sheet (brief 166, S3g): the top-left of its box's origin to x, y; the others stay where
   * they are. Pairs of pins its drop rests on are joined, as a symbol's drop joins them (brief 136).
   */
  | { type: 'schematic.unit.move'; id: string; unit: number; x: number; y: number; connect?: PinRef[][] };

/** The edit of a module with one of its halves changed: nothing left, it goes. */
function setEdit(p: Project, moduleId: string, edit: SymbolEdit): void {
  const { [moduleId]: _old, ...rest } = p.symbolEdits ?? {};
  const kept = { ...(edit.pins ? { pins: edit.pins } : {}), ...(edit.units ? { units: edit.units } : {}) };
  p.symbolEdits = kept.pins || kept.units ? { ...rest, [moduleId]: kept } : rest;
  if (!Object.keys(p.symbolEdits).length) delete p.symbolEdits;
}

export function applySchematicSymbolCommand(p: Project, cmd: SchematicSymbolCommand, lookup: ModuleLookup): Record<string, unknown> {
  if (cmd.type === 'schematic.unit.move') return moveUnit(p, cmd, lookup);
  if (cmd.type === 'schematic.symbol.units') return setUnits(p, cmd, lookup);
  const def = lookup(cmd.moduleId);
  if (!def) throw new Error(`There is no module ${cmd.moduleId}.`);
  if (!isBoxSymbol(def)) throw new Error(`${def.name} is not drawn as a box of pins: its symbol is a standard one, and its pins' places are its own.`);
  if (cmd.pins === null) {
    setEdit(p, cmd.moduleId, { units: p.symbolEdits?.[cmd.moduleId]?.units });
    return { module: cmd.moduleId, symbol: 'its own' };
  }
  if (!Array.isArray(cmd.pins)) throw new Error('pins lists every pin of the module once, { id, side }, in the order each side reads.');
  const ids = new Set(def.pins!.map((pin) => pin.id)), seen = new Set<string>();
  for (const pin of cmd.pins) {
    if (!pin || typeof pin.id !== 'string' || !ids.has(pin.id)) throw new Error(`${def.name} has no pin ${pin?.id}. Pins: ${[...ids].join(', ')}.`);
    if (!SYMBOL_SIDES.includes(pin.side)) throw new Error(`A pin stands on the ${SYMBOL_SIDES.join(', ')} side of the box.`);
    if (seen.has(pin.id)) throw new Error(`${pin.id} is listed twice.`);
    seen.add(pin.id);
  }
  const missing = [...ids].filter((id) => !seen.has(id));
  if (missing.length) throw new Error(`Every pin is placed: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} missing.`);
  setEdit(p, cmd.moduleId, { pins: cmd.pins.map((pin) => ({ id: pin.id, side: pin.side })), units: p.symbolEdits?.[cmd.moduleId]?.units });
  const count = (side: SymbolSide) => cmd.pins!.filter((pin) => pin.side === side).length;
  return { module: cmd.moduleId, sides: Object.fromEntries(SYMBOL_SIDES.map((side) => [side, count(side)])), parts: p.parts.filter((part) => part.moduleId === cmd.moduleId).map((part) => part.id) };
}

function setUnits(p: Project, cmd: Extract<SchematicSymbolCommand, { type: 'schematic.symbol.units' }>, lookup: ModuleLookup): Record<string, unknown> {
  const def = lookup(cmd.moduleId);
  if (!def) throw new Error(`There is no module ${cmd.moduleId}.`);
  if (!isBoxSymbol(def)) throw new Error(`${def.name} is not drawn as a box of pins: only a box is drawn as sub-components.`);
  const parts = p.parts.filter((part) => part.moduleId === cmd.moduleId).map((part) => part.id);
  if (cmd.units === null) {
    setEdit(p, cmd.moduleId, { pins: p.symbolEdits?.[cmd.moduleId]?.pins });
  } else {
    const units = readSymbolUnits(cmd.units, def.name);
    const ids = new Set(def.pins!.map((pin) => pin.id));
    const unknown = Object.keys(units.of).filter((id) => !ids.has(id));
    if (unknown.length) throw new Error(`${def.name} has no pin ${unknown.join(', ')}.`);
    const empty = units.names.map((_, i) => i + 1).filter((unit) => !def.pins!.some((pin) => (units.of[pin.id] ?? 1) === unit));
    if (units.names.length >= 2 && empty.length) throw new Error(`Sub-component ${empty.map((unit) => units.names[unit - 1]).join(', ')} has no pin: give it pins or take it away.`);
    setEdit(p, cmd.moduleId, { pins: p.symbolEdits?.[cmd.moduleId]?.pins, units });
    // Where the sub-components of its parts stood is kept for those still there; the rest go back into the row.
    for (const part of p.parts) if (part.moduleId === cmd.moduleId && part.schematic?.units) {
      const kept = Object.entries(part.schematic.units).filter(([unit]) => Number(unit) <= units.names.length);
      if (kept.length) part.schematic.units = Object.fromEntries(kept); else delete part.schematic.units;
    }
  }
  const drawn = lookup(cmd.moduleId) && p.symbolEdits?.[cmd.moduleId]?.units;
  return { module: cmd.moduleId, units: drawn ? drawn.names : 'one box', parts };
}

const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;

function moveUnit(p: Project, cmd: Extract<SchematicSymbolCommand, { type: 'schematic.unit.move' }>, lookup: ModuleLookup): Record<string, unknown> {
  const part = partOf(p, cmd.id);
  if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.y) || Math.abs(cmd.x) > 1e5 || Math.abs(cmd.y) > 1e5) throw new Error('A sub-component needs finite x and y sheet coordinates within ±100000.');
  const layout = partSymbolLayout(p, lookup, part);
  const units = layout?.units;
  if (!units) throw new Error(`${part.id} is drawn as one box: it has no sub-components to move apart.`);
  const unit = units.find((item) => item.index === cmd.unit);
  if (!unit) throw new Error(`${part.id} has no sub-component ${cmd.unit}: it has ${units.map((item) => `${item.index} (${item.name})`).join(', ')}.`);
  const origin = part.schematic ?? { x: 60, y: 40 };
  const x = snap(cmd.x), y = snap(cmd.y);
  // The first stands where the part stands: moving it moves the part, and the others are kept where they were.
  const at = new Map(units.map((item) => [item.index, { x: origin.x + item.dx, y: origin.y + item.dy }]));
  at.set(unit.index, { x, y });
  const first = at.get(units[0].index)!;
  part.schematic = { ...origin, x: first.x, y: first.y, units: Object.fromEntries(units.slice(1).map((item) => [String(item.index), { dx: at.get(item.index)!.x - first.x, dy: at.get(item.index)!.y - first.y }])) };
  const connected = (cmd.connect ?? []).map((pins) => applyNetCommand(p, { type: 'net.connect', pins }, lookup).net);
  return { id: part.id, unit: unit.name, at: [x, y], connected };
}
