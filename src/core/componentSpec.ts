import { joinPads } from './kicadLibrary';
import { SEAT_PORT } from './mate';
import type { PcbFootprint } from './pcbFootprint';
import { electricalRole } from './electricalRole';
import { symbolLayout } from './schematic';
import { isBoxSymbol } from './schematicSymbolEdits';
import type { SymbolSide } from './symbols';
import type { Category, ModuleDef, PinDef, PinKind } from './types';

/**
 * A component a person defines from nothing (brief 166, S3e): a chip, a breakout or a connector that no library holds — its
 * name, the letters of its designator, what it is, its pins by number with their names, kinds and sides, and a footprint of
 * KiCad's libraries (or the project's own), or none. It becomes a module of this project, drawn as a box; editing it again
 * keeps what else the module says (its picture, its pins' functions, how it is made).
 */
export interface ComponentPin { number: string; name: string; kind: PinKind; side: SymbolSide }
export interface ComponentSpec {
  name: string;
  /** The letters of its designator: U, J, Q … */
  prefix: string;
  category: Category;
  description: string;
  pins: ComponentPin[];
  /** A footprint Library:Name; null for none; "keep" for the one the module has (editing). */
  footprint: string | null;
}

export const KEEP_FOOTPRINT = 'keep';

/** The kinds of part a component can be, as the catalogue sorts them. */
export const COMPONENT_CATEGORIES: Category[] = ['custom', 'controller', 'sensor', 'driver', 'power', 'comms', 'display', 'connector', 'passive'];

/** Each kind of pin in a person's words. */
export const PIN_KIND_WORDS: Record<PinKind, string> = {
  input: 'Input', output: 'Output', io: 'In / out', power_in: 'Power in', power_out: 'Power out', ground: 'Ground', passive: 'Passive',
};
export const PIN_KINDS = Object.keys(PIN_KIND_WORDS) as PinKind[];

const PIN_NUMBER = /^[A-Za-z0-9_+\-]{1,16}$/;
const MAX_PINS = 512;

/** What is wrong with a component as it is written, in words; nothing when it can be made. */
export function componentProblems(spec: ComponentSpec): string[] {
  const shaped = !!spec && typeof spec.name === 'string' && typeof spec.prefix === 'string' && typeof spec.description === 'string' && Array.isArray(spec.pins) && spec.pins.every((pin) => !!pin && typeof pin.number === 'string' && typeof pin.name === 'string');
  if (!shaped) return ['A component is its name, designator letters, kind, what it is, its pins (number, name, kind, side) and its footprint.'];
  const out: string[] = [];
  if (!spec.name.trim()) out.push('It needs a name.');
  else if (spec.name.trim().length > 80) out.push('Its name is longer than 80 characters.');
  if (!/^[A-Z]{1,4}$/.test(spec.prefix)) out.push('Its designator starts with 1 to 4 capital letters (U, J, Q …).');
  if (!COMPONENT_CATEGORIES.includes(spec.category)) out.push(`Its kind is one of ${COMPONENT_CATEGORIES.join(', ')}.`);
  if (spec.description.length > 1000) out.push('What it is takes at most 1000 characters.');
  if (!spec.pins.length) out.push('It needs at least one pin.');
  if (spec.pins.length > MAX_PINS) out.push(`It has more than ${MAX_PINS} pins.`);
  const seen = new Set<string>();
  for (const [i, pin] of spec.pins.entries()) {
    if (!PIN_NUMBER.test(pin.number)) out.push(`Pin ${i + 1}: its number “${pin.number}” is letters, digits, _, + or -, at most 16.`);
    else if (seen.has(pin.number)) out.push(`Pin ${pin.number} is there twice.`);
    seen.add(pin.number);
    if (pin.name.length > 40) out.push(`Pin ${pin.number}: its name is longer than 40 characters.`);
    if (!PIN_KINDS.includes(pin.kind)) out.push(`Pin ${pin.number}: its kind is one of ${PIN_KINDS.join(', ')}.`);
    if (!['left', 'right', 'top', 'bottom'].includes(pin.side)) out.push(`Pin ${pin.number}: its side is left, right, top or bottom.`);
  }
  return out;
}

/** A module id for a new component: component.<its name>, unique in what `taken` knows. */
export function componentId(name: string, taken: (id: string) => boolean): string {
  const base = `component.${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'part'}`;
  let id = base;
  for (let k = 2; taken(id); k++) id = `${base}-${k}`;
  return id;
}

/** A footprint read for a component: its name (Library:Name), its pads and whether it is surface-mount. */
export interface ComponentFootprint { id: string; footprint: PcbFootprint; mount: 'smd' | 'tht' }

/**
 * The component as a module: its pins by number (a pin's number is its id, and the pad of that number on the footprint is its
 * pad), each on its side, in the order written; the footprint's pads joined to them; a block of the footprint's size in 3D.
 * `before` is the module it replaces: what this does not say of it — its pins' functions and voltages, its picture, how it is
 * made — is kept, and so is its footprint when the spec says "keep".
 */
export function componentModule(spec: ComponentSpec, id: string, footprint?: ComponentFootprint, before?: ModuleDef): ModuleDef {
  const problems = componentProblems(spec);
  if (problems.length) throw new Error(problems.join(' '));
  const old = new Map((before?.pins ?? []).map((pin) => [pin.id, pin]));
  const pins: PinDef[] = spec.pins.map((pin) => {
    const { pos: _pos, ...kept } = old.get(pin.number) ?? ({} as Partial<PinDef>);
    return { ...kept, id: pin.number, name: pin.name.trim() || pin.number, kind: pin.kind, side: pin.side };
  });
  const ids = pins.map((pin) => pin.id);
  const pads = footprint ? joinPads(footprint.footprint, new Map(ids.map((pin) => [pin, pin])), ids)
    : spec.footprint === KEEP_FOOTPRINT && before?.footprint ? joinPads(before.footprint, new Map(ids.map((pin) => [pin, pin])), ids) : undefined;
  const at = new Map((pads?.pads ?? []).map((pad) => [pad.pinId, pad.at]));
  for (const pin of pins) { const pos = at.get(pin.id); if (pos) pin.pos = pos; }
  const tall = footprint?.mount === 'tht' ? 3 : 1.2;
  const block = (width: number, height: number) => ({ primitives: [{ shape: { type: 'box' as const, size: [width, height, tall] as [number, number, number] }, position: [0, 0, tall / 2] as [number, number, number], color: '#2b2b2b', material: 'plastic' as const }] });
  const geometry = footprint ? block(footprint.footprint.width, footprint.footprint.height) : before?.geometry ?? block(5, 5);
  const { footprint: _fp, schematicSymbol: _symbol, ...rest } = before ?? ({} as Partial<ModuleDef>);
  const { kicad_footprint: _old, ...specs } = before?.specs ?? {};
  const footprintName = footprint?.id ?? (pads ? before?.specs?.kicad_footprint : undefined);
  return {
    ...rest,
    id,
    name: spec.name.trim(),
    domain: 'electronic',
    category: spec.category,
    description: spec.description.trim() || undefined,
    refPrefix: spec.prefix,
    electricalRole: 'component',
    specs: { ...specs, ...(footprintName !== undefined ? { kicad_footprint: footprintName } : {}) },
    geometry,
    pins,
    schematicPinOrder: ids,
    ...(pads ? { footprint: pads } : {}),
    // What a board holds it by in the robot (brief 181).
    ports: before?.ports?.length ? before.ports : [SEAT_PORT],
  } as ModuleDef;
}

/** Whether a module is edited as a component: a board component drawn as a box, of a kind a component can be (a module, a board or a motor is not). */
export const isComponent = (def: ModuleDef | undefined): boolean => !!def && isBoxSymbol(def) && electricalRole(def) === 'component' && COMPONENT_CATEGORIES.includes(def.category);

/** A module as a component to edit: its pins as its box draws them (in order, side by side), its footprint kept. */
export function componentOf(def: ModuleDef): ComponentSpec {
  // As one box: sub-components are the drawing's, kept apart from what the component is (brief 166, S3g).
  const layout = symbolLayout(def.units ? { ...def, units: undefined } : def);
  const order = (side: SymbolSide) => layout.pins.filter((pin) => pin.side === side).sort((a, b) => (side === 'top' || side === 'bottom' ? a.x - b.x : a.y - b.y));
  const pins = (['left', 'top', 'right', 'bottom'] as SymbolSide[]).flatMap((side) => order(side).map(({ pin }) => ({ number: pin.id, name: pin.name, kind: pin.kind, side })));
  return {
    name: def.name, prefix: def.refPrefix ?? 'U', category: COMPONENT_CATEGORIES.includes(def.category) ? def.category : 'custom',
    description: def.description ?? '', pins, footprint: def.footprint ? KEEP_FOOTPRINT : null,
  };
}

const KIND_WORDS: [RegExp, PinKind][] = [
  [/^(gnd|ground|vss|0v)$/i, 'ground'], [/^(pwr_?out|power_?out|supply_?out)$/i, 'power_out'], [/^(pwr|power|power_?in|supply|pwr_?in)$/i, 'power_in'],
  [/^(in|input|i)$/i, 'input'], [/^(out|output|o|oc|od|open.?drain)$/i, 'output'], [/^(io|i\/o|inout|bidir|bidirectional|tri.?state)$/i, 'io'],
  [/^(passive|pas|p|nc|n\/c)$/i, 'passive'],
];
const kindWord = (word: string): PinKind | undefined => KIND_WORDS.find(([pattern]) => pattern.test(word))?.[1];
/** A pin's kind from its name, when a list does not say it: grounds, then supplies, else a pin that goes both ways. */
export const kindOfName = (name: string): PinKind =>
  /^(A|D|P)?GND|^VSS|^0V$/i.test(name) ? 'ground' : /^(V(CC|DD|IN|BAT|BUS|IO|\+)|AVCC|AVDD|DVDD|[0-9]V[0-9]*$|\+?[0-9.]+V$)/i.test(name) ? 'power_in' : 'io';
const sideWord = (word: string): SymbolSide | undefined => (['left', 'right', 'top', 'bottom'] as SymbolSide[]).find((side) => side === word.toLowerCase());

/**
 * A pin list pasted from a datasheet: a pin a line — its number, its name, and if given its kind (input, output, power, ground …)
 * and side — split by tabs, commas or semicolons, else by spaces. A line whose first word is not a pin number (a heading) is
 * skipped. Pins whose side is not given go as a DIP draws them: the first half on the left, the rest on the right.
 */
export function readPinList(text: string): ComponentPin[] {
  const rows = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => (/[\t,;]/.test(line) ? line.split(/[\t,;]/) : line.split(/\s+/)).map((cell) => cell.trim()).filter(Boolean));
  return completePins(rows.filter((cells) => PIN_NUMBER.test(cells[0]) && !/^(pin|no|number|#)$/i.test(cells[0])).map((cells) => {
    const [number, name = number, ...more] = cells;
    return { number, name: name.slice(0, 40), kind: more.map(kindWord).find(Boolean), side: more.map(sideWord).find(Boolean) };
  }));
}

/**
 * Pins with what they leave out filled in: a name is the number, a kind follows from the name (grounds, supplies, else both
 * ways), and a side is as a DIP draws it — the first half of the pins on the left, the rest on the right.
 */
export function completePins(pins: { number: string; name?: string; kind?: PinKind; side?: SymbolSide }[]): ComponentPin[] {
  const half = Math.ceil(pins.length / 2);
  return pins.map((pin, i) => {
    const name = pin.name?.trim() || pin.number;
    return { number: pin.number, name, kind: pin.kind ?? kindOfName(name), side: pin.side ?? (i < half ? 'left' : 'right') };
  });
}

/** Which pins have no pad of their number on a footprint, and which of its pads no pin. */
export function padMatch(pins: ComponentPin[], padNumbers: string[]): { bare: string[]; spare: string[] } {
  const numbers = new Set(pins.map((pin) => pin.number)), pads = new Set(padNumbers);
  return { bare: pins.map((pin) => pin.number).filter((number) => !pads.has(number)), spare: [...pads].filter((number) => !numbers.has(number)) };
}
