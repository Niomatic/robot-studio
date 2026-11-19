import type { SymbolUnits } from './schematicSymbolEdits';
import type { ModuleDef, PinKind } from './types';

/** How a big symbol is split for a person at one click (brief 166, S3g). */
export type UnitSplit = 'power' | 'prefix';

const SUPPLY: PinKind[] = ['power_in', 'power_out', 'ground'];
const MAX = 32;

/** A box's pins and which sub-component each is in now, read from the module as drawn. */
export function unitsOf(def: ModuleDef): SymbolUnits {
  if (!def.units || def.units.length < 2) return { names: [], of: {} };
  return { names: [...def.units], of: Object.fromEntries((def.pins ?? []).filter((pin) => (pin.unit ?? 1) > 1).map((pin) => [pin.id, pin.unit!])) };
}

/**
 * A first split of a big symbol, for the person to refine: its supplies apart from its signals ("power"), or its pins grouped by
 * the letters their names begin with — the ports of a microcontroller (PA, PB …), a memory's address and data lines (A, D, DQ) —
 * supplies apart, a group of fewer than four pins with the others ("prefix"). Null when it makes fewer than two.
 */
export function suggestedUnits(def: ModuleDef, how: UnitSplit): SymbolUnits | null {
  const pins = def.pins ?? [];
  const supply = pins.filter((pin) => SUPPLY.includes(pin.kind));
  if (how === 'power') {
    if (!supply.length || supply.length === pins.length) return null;
    return { names: ['Signals', 'Power'], of: Object.fromEntries(supply.map((pin) => [pin.id, 2])) };
  }
  const groups = new Map<string, string[]>();
  for (const pin of pins) {
    if (SUPPLY.includes(pin.kind)) continue;
    const prefix = /^[A-Za-z]+/.exec(pin.name)?.[0]?.toUpperCase() ?? 'Other';
    groups.set(prefix, [...groups.get(prefix) ?? [], pin.id]);
  }
  const big = [...groups].filter(([, ids]) => ids.length >= 4).slice(0, MAX - 2);
  const rest = pins.filter((pin) => !SUPPLY.includes(pin.kind) && !big.some(([, ids]) => ids.includes(pin.id))).map((pin) => pin.id);
  const named: [string, string[]][] = [...big, ...(rest.length ? [['Other', rest] as [string, string[]]] : []), ...(supply.length ? [['Power', supply.map((pin) => pin.id)] as [string, string[]]] : [])];
  if (named.length < 2) return null;
  return { names: named.map(([name]) => name), of: Object.fromEntries(named.flatMap(([, ids], i) => (i ? ids.map((id) => [id, i + 1]) : []))) };
}
