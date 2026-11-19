import type { SymbolSide } from './symbols';
import type { ModuleDef } from './types';

/**
 * How a module's box is drawn in this project (brief 166, S3c): on which side of the box each pin stands — left, right, top or
 * bottom — and in which order, as a person sets it in the symbol editor. Kept per module id, so a catalogue part stays the
 * catalogue's and only its drawing here changes; the pins themselves (their ids, names and what they connect) never do.
 */
export interface SymbolEdit {
  pins?: { id: string; side: SymbolSide }[];
  /**
   * Its sub-components as this project draws them (brief 166, S3g): their names and which one each pin is in (1-based; the
   * first when a pin is not named). Fewer than two names draws it as one box, whatever the module says.
   */
  units?: SymbolUnits;
}
export interface SymbolUnits { names: string[]; of: Record<string, number> }
export type SymbolEdits = Record<string, SymbolEdit>;

export const SYMBOL_SIDES: readonly SymbolSide[] = ['left', 'right', 'top', 'bottom'];

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Whether a module is drawn as a box of pins, the kind whose sides can be chosen (not a standard symbol, not a device). */
export const isBoxSymbol = (def: ModuleDef | undefined): boolean => !!def?.pins?.length && !def.schematicSymbol;

/** Sub-components as a symbol edit holds them: 0 or 2 to 32 names, each pin in one of them. */
export function readSymbolUnits(value: unknown, where: string): SymbolUnits {
  if (!record(value) || !Array.isArray(value.names) || !record(value.of) || value.names.length > 32 || value.names.length === 1) throw new Error(`The sub-components of ${where} are { names: [2 to 32 names], of: { pin: number } }, or no names for one box.`);
  const names = value.names.map((name) => { if (typeof name !== 'string' || !name.trim() || name.length > 40) throw new Error(`A sub-component of ${where} is named by 1 to 40 characters.`); return name.trim(); });
  if (new Set(names).size !== names.length) throw new Error(`Two sub-components of ${where} have one name.`);
  const of: Record<string, number> = {};
  for (const [pin, unit] of Object.entries(value.of)) {
    if (!Number.isInteger(unit) || (unit as number) < 1 || (unit as number) > Math.max(1, names.length)) throw new Error(`Pin ${pin} of ${where} is in sub-component ${String(unit)}: there are ${names.length}.`);
    if ((unit as number) > 1) of[pin] = unit as number;
  }
  return { names, of };
}

/** One module's edit, checked against nothing but its shape: whether its pins exist is the command's to say. */
function edit(value: unknown, where: string): SymbolEdit {
  if (!record(value) || Object.keys(value).some((key) => key !== 'pins' && key !== 'units') || value.pins !== undefined && (!Array.isArray(value.pins) || value.pins.length > 512)) throw new Error(`The symbol of ${where} is { pins: [{ id, side }], units: { names, of } }.`);
  const seen = new Set<string>();
  const pins = Array.isArray(value.pins) ? value.pins.map((pin) => {
    if (!record(pin) || typeof pin.id !== 'string' || !SYMBOL_SIDES.includes(pin.side as SymbolSide) || seen.has(pin.id)) throw new Error(`A pin of the symbol of ${where} is { id, side } with side ${SYMBOL_SIDES.join(', ')}, each pin once.`);
    seen.add(pin.id);
    return { id: pin.id, side: pin.side as SymbolSide };
  }) : undefined;
  return { ...(pins ? { pins } : {}), ...(value.units !== undefined ? { units: readSymbolUnits(value.units, where) } : {}) };
}

export function normalizeSymbolEdits(value: unknown): SymbolEdits | undefined {
  if (value === undefined || value === null) return undefined;
  if (!record(value)) throw new Error('The symbols drawn in this project are an object of module id → { pins }.');
  const out: SymbolEdits = {};
  for (const [id, raw] of Object.entries(value)) { const one = edit(raw, id); if (one.pins || one.units) out[id] = one; }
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
  const side = new Map((symbol.pins ?? []).map((pin) => [pin.id, pin.side]));
  // Its sub-components as drawn here: the edit's names, or one box when it names fewer than two (brief 166, S3g).
  const units = symbol.units && (symbol.units.names.length >= 2 ? symbol.units : null);
  const pins = def.pins!.map((pin) => {
    const placed = side.has(pin.id) ? { ...pin, side: side.get(pin.id)! } : pin;
    if (symbol.units === undefined) return placed;
    const { unit: _unit, ...rest } = placed;
    const unit = units?.of[pin.id];
    return unit && unit > 1 ? { ...rest, unit } : rest;
  });
  const { units: _own, ...base } = def;
  const out: ModuleDef = {
    ...(symbol.units === undefined ? def : base), pins,
    ...(units ? { units: [...units.names] } : {}),
    ...(symbol.pins ? { schematicPinOrder: symbol.pins.map((pin) => pin.id).filter((id) => def.pins!.some((pin) => pin.id === id)) } : {}),
  };
  edited.set(def, { edit: symbol, def: out });
  return out;
}
