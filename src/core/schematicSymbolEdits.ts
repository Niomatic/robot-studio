import type { SymbolSide } from './symbols';
import type { ModuleDef } from './types';

/**
 * How a module's box is drawn in this project (brief 166, S3c): on which side of the box each pin stands — left, right, top or
 * bottom — and in which order, as a person sets it in the symbol editor. Kept per module id, so a catalogue part stays the
 * catalogue's and only its drawing here changes; the pins themselves (their ids, names and what they connect) never do.
 */
export interface SymbolEdit { pins: { id: string; side: SymbolSide }[] }
export type SymbolEdits = Record<string, SymbolEdit>;

export const SYMBOL_SIDES: readonly SymbolSide[] = ['left', 'right', 'top', 'bottom'];

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Whether a module is drawn as a box of pins, the kind whose sides can be chosen (not a standard symbol, not a device). */
export const isBoxSymbol = (def: ModuleDef | undefined): boolean => !!def?.pins?.length && !def.schematicSymbol;

/** One module's edit, checked against nothing but its shape: whether its pins exist is the command's to say. */
function edit(value: unknown, where: string): SymbolEdit {
  if (!record(value) || Object.keys(value).some((key) => key !== 'pins') || !Array.isArray(value.pins) || value.pins.length > 512) throw new Error(`The symbol of ${where} is { pins: [{ id, side }] }.`);
  const seen = new Set<string>();
  return { pins: value.pins.map((pin) => {
    if (!record(pin) || typeof pin.id !== 'string' || !SYMBOL_SIDES.includes(pin.side as SymbolSide) || seen.has(pin.id)) throw new Error(`A pin of the symbol of ${where} is { id, side } with side ${SYMBOL_SIDES.join(', ')}, each pin once.`);
    seen.add(pin.id);
    return { id: pin.id, side: pin.side as SymbolSide };
  }) };
}

export function normalizeSymbolEdits(value: unknown): SymbolEdits | undefined {
  if (value === undefined || value === null) return undefined;
  if (!record(value)) throw new Error('The symbols drawn in this project are an object of module id → { pins }.');
  const out: SymbolEdits = {};
  for (const [id, raw] of Object.entries(value)) out[id] = edit(raw, id);
  return Object.keys(out).length ? out : undefined;
}

const edited = new WeakMap<ModuleDef, { edit: SymbolEdit; def: ModuleDef }>();

/**
 * The module as this project draws it: each listed pin on its side, the box laid out in the listed order. The same object
 * for the same edit, so what is worked out from a module (its layout) is kept.
 */
export function withSymbolEdit(def: ModuleDef, symbol: SymbolEdit | undefined): ModuleDef {
  if (!symbol || !isBoxSymbol(def)) return def;
  const kept = edited.get(def);
  if (kept?.edit === symbol) return kept.def;
  const side = new Map(symbol.pins.map((pin) => [pin.id, pin.side]));
  const out: ModuleDef = { ...def, pins: def.pins!.map((pin) => (side.has(pin.id) ? { ...pin, side: side.get(pin.id)! } : pin)), schematicPinOrder: symbol.pins.map((pin) => pin.id).filter((id) => def.pins!.some((pin) => pin.id === id)) };
  edited.set(def, { edit: symbol, def: out });
  return out;
}
