import { footprintSize } from './geometry';
import type { ModuleDef, PinDef, Vec2, Vec3 } from './types';

/** `drill` 0 is a surface-mount land, on the side its part is placed on; `corner` rounds a rectangular pad (the radius as a share of its shorter side, 0–0.5). */
export interface PcbFootprintPad { number: string; pinId: string; at: Vec2; size: Vec2; drill: number; shape: 'circle' | 'rect' | 'oval'; corner?: number; /** A land the footprint gives no paste (a test pad). */ paste?: false }
export const isSmdPad = (pad: { drill: number }): boolean => pad.drill === 0;
export interface PcbFootprintHole { id: string; at: Vec2; diameter: number }
export interface PcbFootprintModel { assetId: string; offset: Vec3; rotation: Vec3 }
export interface PcbFootprint {
  width: number; height: number;
  name?: string;
  pads?: PcbFootprintPad[];
  holes?: PcbFootprintHole[];
  courtyard?: Vec2[];
  /** Silkscreen of the component side as open or closed outlines: what shows where the part sits and which way round. */
  silk?: Vec2[][];
  models?: PcbFootprintModel[];
  provenance?: { manufacturer: string; mpn: string; revision: string; url: string };
  /** Purchased-module terminals exposed for wiring, with no solder pad on its carrier. */
  offboardPins?: string[];
  assembly?: string[];
}
export interface ResolvedPcbFootprint extends PcbFootprint {
  pads: PcbFootprintPad[]; holes: PcbFootprintHole[]; courtyard: Vec2[]; models: PcbFootprintModel[]; offboardPins: string[]; assembly: string[];
  /** Explicit, sourced geometry passed validation; this is not fabrication or RF certification. */
  verified: boolean; warnings: string[];
}

const safeId = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const safeName = /^[A-Za-z][A-Za-z0-9_-]{0,95}$/;
function fail(message: string): never { throw new Error('PCB footprint: ' + message); }
function text(value: unknown, label: string, limit = 256): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || /[\x00-\x1f]/.test(value)) fail(label + ' must be nonempty bounded text.');
}
function finite(value: unknown, min: number, max: number, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(label + ' is outside its finite range.');
}
function point(value: unknown, length: 2 | 3, label: string): void {
  if (!Array.isArray(value) || value.length !== length) fail(label + ' must have ' + length + ' coordinates.');
  value.forEach((number) => finite(number, -100000, 100000, label));
}
function list(value: unknown, limit: number, label: string): asserts value is unknown[] {
  if (!Array.isArray(value) || value.length > limit) fail(label + ' must be a bounded list.');
}
function record(value: unknown, keys: string[], label: string): void {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => !keys.includes(key))) fail(label + ' has unsupported fields or is not an object.');
}

/** Resolve one carrier interface; logical pins on the purchased module need not all touch its carrier. */
export function normalizePcbFootprint(raw: unknown, pins?: PinDef[]): PcbFootprint {
  record(raw, ['width', 'height', 'name', 'pads', 'holes', 'courtyard', 'silk', 'models', 'provenance', 'offboardPins', 'assembly'], 'definition');
  const f = raw as PcbFootprint;
  finite(f.width, .1, 10000, 'width'); finite(f.height, .1, 10000, 'height');
  const pinIds = pins && new Set(pins.map((pin) => pin.id));
  for (const [key, limit] of [['pads', 2048], ['holes', 128], ['courtyard', 128], ['models', 16], ['offboardPins', 2048], ['assembly', 64]] as const) if (f[key] !== undefined) list(f[key], limit, key);
  if (f.name !== undefined && (typeof f.name !== 'string' || !safeName.test(f.name))) fail('name must be a safe library slug.');
  if (f.provenance !== undefined) {
    record(f.provenance, ['manufacturer', 'mpn', 'revision', 'url'], 'provenance');
    for (const [key, value] of Object.entries(f.provenance)) text(value, 'provenance ' + key, key === 'url' ? 2048 : 256);
    if (!['manufacturer', 'mpn', 'revision', 'url'].every((key) => typeof f.provenance![key as keyof typeof f.provenance] === 'string')) fail('provenance needs manufacturer, mpn, revision and URL.');
    try { const url = new URL(f.provenance.url); if (url.protocol !== 'https:' || url.username || url.password) fail('provenance URL must use HTTPS without credentials.'); }
    catch { fail('provenance URL must use HTTPS without credentials.'); }
  }
  const pads = f.pads ?? [];
  list(pads, 2048, 'pads');
  const numbers = new Set<string>(), bound = new Set<string>();
  for (const pad of pads) {
    record(pad, ['number', 'pinId', 'at', 'size', 'drill', 'shape', 'corner', 'paste'], 'pad');
    if (typeof pad.number !== 'string' || !safeId.test(pad.number) || numbers.has(pad.number)) fail('physical pad numbers must be safe and unique.');
    text(pad.pinId, 'logical pin', 128);
    if (pinIds && !pinIds.has(pad.pinId)) fail('pad ' + pad.number + ' refers to an unknown logical pin.');
    point(pad.at, 2, 'pad position'); point(pad.size, 2, 'pad size');
    finite(pad.size[0], .1, 100, 'pad width'); finite(pad.size[1], .1, 100, 'pad height'); finite(pad.drill, 0, 50, 'pad drill');
    if (!['circle', 'rect', 'oval'].includes(pad.shape)) fail('pad shape must be circle, rect or oval.');
    if (pad.drill > 0 && pad.drill < .1) fail('a drilled pad needs a hole of at least 0.1 mm; 0 is a surface-mount land.');
    if (pad.drill >= Math.min(...pad.size)) fail('pad copper must surround its drill.');
    if (pad.corner !== undefined) { finite(pad.corner, 0, .5, 'pad corner'); if (pad.shape !== 'rect') fail('only a rectangular pad has rounded corners.'); }
    if (pad.shape === 'circle' && pad.size[0] !== pad.size[1]) fail('a circular pad needs equal width and height.');
    if (pad.paste !== undefined && (pad.paste !== false || pad.drill !== 0)) fail('only a surface-mount land can be given no paste (paste: false).');
    numbers.add(pad.number); bound.add(pad.pinId);
  }
  const offboardPins = f.offboardPins ?? []; list(offboardPins, 2048, 'off-board pins');
  const outside = new Set<string>();
  for (const id of offboardPins) { text(id, 'off-board pin', 128); if (pinIds && !pinIds.has(id) || bound.has(id) || outside.has(id)) fail('off-board pins must be unique known pins with no carrier pad.'); outside.add(id); }
  if (f.pads !== undefined && pinIds) for (const id of pinIds) if (!bound.has(id) && !outside.has(id)) fail('logical pin ' + id + ' needs a carrier pad or an explicit off-board declaration.');
  const holes = f.holes ?? []; list(holes, 128, 'mounting holes');
  const holeIds = new Set<string>();
  for (const hole of holes) {
    record(hole, ['id', 'at', 'diameter'], 'mounting hole');
    if (!hole || typeof hole.id !== 'string' || !safeId.test(hole.id) || holeIds.has(hole.id)) fail('mounting hole IDs must be safe and unique.');
    point(hole.at, 2, 'mounting hole'); finite(hole.diameter, .3, 50, 'mounting hole diameter'); holeIds.add(hole.id);
  }
  const courtyard = f.courtyard;
  if (courtyard !== undefined) {
  list(courtyard, 128, 'courtyard'); if (courtyard.length < 3) fail('courtyard needs at least three points.');
  courtyard.forEach((at) => point(at, 2, 'courtyard'));
  const area = courtyard.reduce((sum, at, i) => { const next = courtyard[(i + 1) % courtyard.length]; return sum + at[0] * next[1] - next[0] * at[1]; }, 0);
  if (Math.abs(area) < .000001) fail('courtyard must enclose an area.');
  }
  const silk = f.silk ?? []; list(silk, 512, 'silkscreen');
  for (const line of silk) { list(line, 256, 'silkscreen outline'); if (line.length < 2) fail('a silkscreen outline needs at least two points.'); line.forEach((at) => point(at, 2, 'silkscreen')); }
  const models = f.models ?? []; list(models, 16, 'models');
  for (const model of models) { record(model, ['assetId', 'offset', 'rotation'], 'model'); if (typeof model.assetId !== 'string' || !safeId.test(model.assetId)) fail('model needs a safe asset ID.'); point(model.offset, 3, 'model offset'); point(model.rotation, 3, 'model rotation'); }
  const assembly = f.assembly ?? []; list(assembly, 64, 'assembly notes'); assembly.forEach((note) => text(note, 'assembly note', 1024));
  return structuredClone(f);
}

/** Logical terminals remain complete while the PCB receives only actual carrier solder pads. */
export function resolvedFootprint(def: ModuleDef): ResolvedPcbFootprint {
  const size = footprintSize(def), f = normalizePcbFootprint(def.footprint ?? size, def.pins ?? []), { width, height } = f;
  const pads: PcbFootprintPad[] = f.pads ?? (def.pins ?? []).map((pin, index) => ({ number: String(index + 1), pinId: pin.id, at: pin.pos ? [...pin.pos] : [(index - ((def.pins?.length ?? 0) - 1) / 2) * 2.54, 0], size: [1.7, 1.7], drill: 1, shape: 'circle' }));
  const holes = f.holes ?? [], courtyard = f.courtyard ?? [[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]] as Vec2[];
  const models = f.models ?? [], offboardPins = f.offboardPins ?? [], assembly = f.assembly ?? [], warnings: string[] = [];
  const verified = f?.pads !== undefined && !!f.provenance;
  if (f?.pads === undefined) warnings.push('Legacy generic through-hole pads; the manufacturer interface has not been verified.');
  else if (!f.provenance) warnings.push('Explicit pads have no manufacturer provenance.');
  return { ...f, width, height, pads, holes, courtyard, models, offboardPins, assembly, verified, warnings };
}
