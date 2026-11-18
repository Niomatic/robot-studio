import { isBoxSymbol, SYMBOL_SIDES } from '../schematicSymbolEdits';
import type { SymbolSide } from '../symbols';
import type { ModuleLookup, Project } from '../types';

/**
 * How a module's box is drawn in this project (brief 166, S3c): every pin on its side — left, right, top or bottom — in the
 * order listed; null draws it the module's own way again. One Undo step; every symbol of that module follows.
 */
export type SchematicSymbolCommand = { type: 'schematic.symbol.set'; moduleId: string; pins: { id: string; side: SymbolSide }[] | null };

export function applySchematicSymbolCommand(p: Project, cmd: SchematicSymbolCommand, lookup: ModuleLookup): Record<string, unknown> {
  const def = lookup(cmd.moduleId);
  if (!def) throw new Error(`There is no module ${cmd.moduleId}.`);
  if (!isBoxSymbol(def)) throw new Error(`${def.name} is not drawn as a box of pins: its symbol is a standard one, and its pins' places are its own.`);
  if (cmd.pins === null) {
    if (p.symbolEdits) {
      const { [cmd.moduleId]: _gone, ...rest } = p.symbolEdits;
      if (Object.keys(rest).length) p.symbolEdits = rest; else delete p.symbolEdits;
    }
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
  p.symbolEdits = { ...p.symbolEdits, [cmd.moduleId]: { pins: cmd.pins.map((pin) => ({ id: pin.id, side: pin.side })) } };
  const count = (side: SymbolSide) => cmd.pins!.filter((pin) => pin.side === side).length;
  return { module: cmd.moduleId, sides: Object.fromEntries(SYMBOL_SIDES.map((side) => [side, count(side)])), parts: p.parts.filter((part) => part.moduleId === cmd.moduleId).map((part) => part.id) };
}
