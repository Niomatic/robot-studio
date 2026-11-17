import type { PcbCopperLayer, PcbMaskColor } from './pcbConfiguration';

/**
 * The board's stack layer by layer (brief 156): every copper layer with its weight, use and display colour, every
 * dielectric between two of them, and the solder mask and silkscreen of each side. Kept beside the four fields a board
 * had before (count, total thickness, copper per layer, mask colour): a board without its own stack has one worked out
 * from those, exactly as before, so its fills and routes stay current.
 */

/** 1 = single-sided; KiCad builds even counts, and circuit-json carries inner1–inner8 (P3 of docs/pcb-altium-plan.md goes further). */
export const PCB_COPPER_COUNTS = [1, 2, 4, 6, 8, 10] as const;
export const PCB_COPPER_USES = ['signal', 'plane', 'mixed'] as const;
export type PcbCopperUse = typeof PCB_COPPER_USES[number];
export const PCB_SILK_COLORS = ['white', 'black', 'yellow'] as const;
export type PcbSilkColor = typeof PCB_SILK_COLORS[number];
/** Copper weights a board house quotes: ½, 1, 2 and 3 oz/ft² (17.5, 35, 70, 105 µm). */
export const COPPER_WEIGHTS = [{ label: '½ oz', thickness: .0175 }, { label: '1 oz', thickness: .035 }, { label: '2 oz', thickness: .07 }, { label: '3 oz', thickness: .105 }] as const;
/**
 * Dielectrics with the constants their makers give: FR4 as KiCad's own default (εr 4.5, tan δ 0.02); Rogers RO4350B
 * (data sheet: design Dk 3.66, Df 0.0037 at 10 GHz); polyimide (DuPont Kapton HN: 3.4, 0.0018 at 1 kHz).
 */
export const DIELECTRIC_MATERIALS = [{ name: 'FR4', epsilon: 4.5, lossTangent: .02 }, { name: 'RO4350B', epsilon: 3.66, lossTangent: .0037 }, { name: 'Polyimide', epsilon: 3.4, lossTangent: .0018 }] as const;
export const DEFAULT_MASK_THICKNESS = .01;

export interface PcbCopperSpec { thickness: number; use?: PcbCopperUse; color?: string }
export interface PcbDielectricSpec { thickness: number; kind?: 'core' | 'prepreg'; material?: string; epsilon?: number; lossTangent?: number }
export interface PcbMaskSpec { color: PcbMaskColor; thickness?: number }
/** What a board may say of its stack beyond the four old fields; each is optional. */
export interface PcbStackSpec {
  /** The copper side of a single-sided board. */
  side?: 'top' | 'bottom';
  copper?: PcbCopperSpec[];
  dielectrics?: PcbDielectricSpec[];
  /** A side's mask, or null for none (a single-sided board's bare side). */
  masks?: { top: PcbMaskSpec | null; bottom: PcbMaskSpec | null };
  silkscreen?: { top: PcbSilkColor | null; bottom: PcbSilkColor | null };
}
export const STACK_SPEC_KEYS = ['side', 'copper', 'dielectrics', 'masks', 'silkscreen'] as const;

/** The stack as it is, every layer resolved. */
export interface PcbStack {
  copper: { layer: PcbCopperLayer; thickness: number; use: PcbCopperUse; color: string | null }[];
  dielectrics: { thickness: number; kind: 'core' | 'prepreg'; material: string; epsilon: number; lossTangent: number }[];
  masks: { top: Required<PcbMaskSpec> | null; bottom: Required<PcbMaskSpec> | null };
  silkscreen: { top: PcbSilkColor | null; bottom: PcbSilkColor | null };
  /** Copper and dielectric together, mm (the masks are not counted, as a board house does not). */
  thickness: number;
}

function fail(message: string): never { throw new Error(message); }
function record(value: unknown, keys: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) || Object.keys(value).some((key) => !keys.includes(key))) fail(`${label} has unsupported fields or is not an object.`);
}
function range(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(`${label} must be between ${min} and ${max}.`);
  return value;
}
const color = (value: unknown, label: string): string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fail(`${label} must be a colour written #rrggbb.`);

/** The copper layers of a count, top to bottom; a single-sided board's one layer is its copper side. */
export function copperLayerNames(count: number, side: 'top' | 'bottom' = 'top'): PcbCopperLayer[] {
  if (count === 1) return [side];
  return ['top', ...Array.from({ length: count - 2 }, (_, i) => `inner${i + 1}` as PcbCopperLayer), 'bottom'];
}

/** Checks what a board says of its stack against its copper count; returns it canonical. */
export function normalizePcbStackSpec(value: Record<string, unknown>, count: number, maskColors: readonly string[]): PcbStackSpec {
  const spec: PcbStackSpec = {};
  if (value.side !== undefined) {
    if (value.side !== 'top' && value.side !== 'bottom') fail('A single-sided board has its copper on the top or the bottom.');
    if (count !== 1) fail('Only a single-sided board (one copper layer) chooses its copper side.');
    spec.side = value.side;
  }
  if (value.copper !== undefined) {
    if (!Array.isArray(value.copper) || value.copper.length !== count) fail(`The stack lists ${count} copper layer${count > 1 ? 's' : ''}; give one entry for each.`);
    spec.copper = value.copper.map((raw, i) => {
      record(raw, ['thickness', 'use', 'color'], `Copper layer ${i + 1}`);
      if (raw.use !== undefined && !PCB_COPPER_USES.includes(raw.use as PcbCopperUse)) fail(`Copper layer ${i + 1} is used for signal, plane or mixed.`);
      return { thickness: range(raw.thickness, .009, .2, `Copper layer ${i + 1} thickness (mm)`), ...(raw.use ? { use: raw.use as PcbCopperUse } : {}), ...(raw.color !== undefined ? { color: color(raw.color, `Copper layer ${i + 1} colour`) } : {}) };
    });
  }
  if (value.dielectrics !== undefined) {
    const expected = Math.max(1, count - 1);
    if (!Array.isArray(value.dielectrics) || value.dielectrics.length !== expected) fail(`The stack has ${expected} dielectric${expected > 1 ? 's' : ''} between its copper; give one entry for each.`);
    spec.dielectrics = value.dielectrics.map((raw, i) => {
      record(raw, ['thickness', 'kind', 'material', 'epsilon', 'lossTangent'], `Dielectric ${i + 1}`);
      if (raw.kind !== undefined && raw.kind !== 'core' && raw.kind !== 'prepreg') fail(`Dielectric ${i + 1} is a core or a prepreg.`);
      if (raw.material !== undefined && (typeof raw.material !== 'string' || !raw.material.trim() || raw.material.length > 40 || /[\x00-\x1f"]/.test(raw.material))) fail(`Dielectric ${i + 1} material must be a short name.`);
      return { thickness: range(raw.thickness, .025, 3, `Dielectric ${i + 1} thickness (mm)`), ...(raw.kind ? { kind: raw.kind as 'core' | 'prepreg' } : {}), ...(raw.material ? { material: (raw.material as string).trim() } : {}), ...(raw.epsilon !== undefined ? { epsilon: range(raw.epsilon, 1, 15, `Dielectric ${i + 1} εr`) } : {}), ...(raw.lossTangent !== undefined ? { lossTangent: range(raw.lossTangent, 0, .1, `Dielectric ${i + 1} loss tangent`) } : {}) };
    });
  }
  if (value.masks !== undefined) {
    record(value.masks, ['top', 'bottom'], 'Solder masks');
    const side = (raw: unknown, name: string): PcbMaskSpec | null => {
      if (raw === null) return null;
      record(raw, ['color', 'thickness'], `${name} solder mask`);
      if (!maskColors.includes(raw.color as string)) fail(`${name} solder mask colour must be one of ${maskColors.join(', ')}.`);
      return { color: raw.color as PcbMaskColor, ...(raw.thickness !== undefined ? { thickness: range(raw.thickness, .005, .1, `${name} solder mask thickness (mm)`) } : {}) };
    };
    if (!('top' in value.masks) || !('bottom' in value.masks)) fail('Solder masks name the top and the bottom (null for none).');
    spec.masks = { top: side(value.masks.top, 'Top'), bottom: side(value.masks.bottom, 'Bottom') };
  }
  if (value.silkscreen !== undefined) {
    record(value.silkscreen, ['top', 'bottom'], 'Silkscreen');
    const side = (raw: unknown, name: string): PcbSilkColor | null => raw === null ? null : PCB_SILK_COLORS.includes(raw as PcbSilkColor) ? raw as PcbSilkColor : fail(`${name} silkscreen colour must be white, black, yellow or null.`);
    if (!('top' in value.silkscreen) || !('bottom' in value.silkscreen)) fail('Silkscreen names the top and the bottom (null for none).');
    spec.silkscreen = { top: side(value.silkscreen.top, 'Top'), bottom: side(value.silkscreen.bottom, 'Bottom') };
  }
  return spec;
}

/** The kind a dielectric is when nothing says: a two-layer board is one core; a multilayer alternates prepreg and core from the outside in. */
const defaultKind = (count: number, index: number): 'core' | 'prepreg' => count <= 2 ? 'core' : index % 2 === 0 ? 'prepreg' : 'core';
const inkOn = (mask: PcbMaskColor | undefined): PcbSilkColor => mask === 'white' ? 'black' : 'white';

/** The whole stack, from the old fields and what the board says of its own. */
export function resolvePcbStack(base: { copperLayers: number; thickness: number; copperThickness: number; solderMaskColor: PcbMaskColor }, spec: PcbStackSpec): PcbStack {
  const count = base.copperLayers, side = spec.side ?? 'top', layers = copperLayerNames(count, side);
  const copper = layers.map((layer, i) => ({ layer, thickness: spec.copper?.[i].thickness ?? base.copperThickness, use: spec.copper?.[i].use ?? 'signal', color: spec.copper?.[i].color ?? null }));
  const copperTotal = copper.reduce((sum, layer) => sum + layer.thickness, 0), gaps = Math.max(1, count - 1);
  const gap = (base.thickness - copperTotal) / gaps;
  const dielectrics = Array.from({ length: gaps }, (_, i) => {
    const given = spec.dielectrics?.[i], material = DIELECTRIC_MATERIALS.find((item) => item.name === (given?.material ?? 'FR4'));
    return { thickness: given?.thickness ?? gap, kind: given?.kind ?? defaultKind(count, i), material: given?.material ?? 'FR4', epsilon: given?.epsilon ?? material?.epsilon ?? 4.5, lossTangent: given?.lossTangent ?? material?.lossTangent ?? .02 };
  });
  const mask = (given: PcbMaskSpec | null | undefined, present: boolean): Required<PcbMaskSpec> | null => given === null || given === undefined && !present ? null : { color: given?.color ?? base.solderMaskColor, thickness: given?.thickness ?? DEFAULT_MASK_THICKNESS };
  // A single-sided board has mask on its copper side only, and is printed on its top.
  const masks = { top: mask(spec.masks?.top, count > 1 || side === 'top'), bottom: mask(spec.masks?.bottom, count > 1 || side === 'bottom') };
  const silk = (given: PcbSilkColor | null | undefined, present: boolean, maskColor: PcbMaskColor | undefined): PcbSilkColor | null => given === null || given === undefined && !present ? null : given ?? inkOn(maskColor ?? base.solderMaskColor);
  const silkscreen = { top: silk(spec.silkscreen?.top, true, masks.top?.color), bottom: silk(spec.silkscreen?.bottom, count > 1, masks.bottom?.color) };
  const thickness = +(copperTotal + dielectrics.reduce((sum, item) => sum + item.thickness, 0)).toFixed(4);
  return { copper, dielectrics, masks, silkscreen, thickness };
}

/** Where each copper layer lies, mm down from the top of the top copper: its top face and its bottom face. */
export function copperDepths(stack: PcbStack): { layer: PcbCopperLayer; top: number; bottom: number }[] {
  let at = 0;
  return stack.copper.map((layer, i) => {
    const entry = { layer: layer.layer, top: at, bottom: at + layer.thickness };
    at = entry.bottom + (stack.dielectrics[i]?.thickness ?? 0);
    return entry;
  });
}

/** A board's stack with every layer written out: what Board setup edits, and what an expected value is compared with. */
export function explicitPcbStackup(resolved: { copperLayers: number; thickness: number; copperThickness: number; solderMaskColor: PcbMaskColor; side?: 'top' | 'bottom'; stack: PcbStack }) {
  const { stack } = resolved;
  return {
    copperLayers: resolved.copperLayers, thickness: resolved.thickness, copperThickness: resolved.copperThickness, solderMaskColor: resolved.solderMaskColor,
    ...(resolved.copperLayers === 1 ? { side: resolved.side ?? 'top' } : {}),
    copper: stack.copper.map(({ thickness, use, color }) => ({ thickness, use, ...(color ? { color } : {}) })) as PcbCopperSpec[],
    dielectrics: stack.dielectrics.map((item) => ({ ...item })) as PcbDielectricSpec[],
    masks: { top: stack.masks.top && { ...stack.masks.top }, bottom: stack.masks.bottom && { ...stack.masks.bottom } } as NonNullable<PcbStackSpec['masks']>,
    silkscreen: { ...stack.silkscreen },
  };
}

/**
 * A stack-up patch laid over what a board says: the four old fields and its own layers kept consistent. A new copper
 * count without its layers falls back to even gaps; layers of its own give the total and the outer copper; the old
 * single mask colour, given alone, colours every mask the board has.
 */
export function mergePcbStackup(current: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...current, ...patch };
  const count = next.copperLayers as number;
  if (patch.copperLayers !== undefined && patch.copper === undefined && Array.isArray(next.copper) && next.copper.length !== count) delete next.copper;
  if (patch.copperLayers !== undefined && patch.dielectrics === undefined && Array.isArray(next.dielectrics) && next.dielectrics.length !== Math.max(1, count - 1)) delete next.dielectrics;
  if (count !== 1 && patch.side === undefined) delete next.side;
  // Going between one side and two, the masks and the silkscreen are worked out afresh (in the board's mask colour) unless they are given.
  if (patch.copperLayers !== undefined && (current.copperLayers === 1) !== (count === 1)) { if (patch.masks === undefined) delete next.masks; if (patch.silkscreen === undefined) delete next.silkscreen; }
  if (patch.solderMaskColor !== undefined && patch.masks === undefined && next.masks && typeof next.masks === 'object') {
    const masks = next.masks as { top: PcbMaskSpec | null; bottom: PcbMaskSpec | null };
    next.masks = { top: masks.top && { ...masks.top, color: patch.solderMaskColor }, bottom: masks.bottom && { ...masks.bottom, color: patch.solderMaskColor } };
  }
  if (patch.masks && typeof patch.masks === 'object') {
    const masks = patch.masks as { top?: PcbMaskSpec | null; bottom?: PcbMaskSpec | null };
    const colour = masks.top?.color ?? masks.bottom?.color;
    if (colour) next.solderMaskColor = colour;
  }
  const copper = next.copper as PcbCopperSpec[] | undefined, dielectrics = next.dielectrics as PcbDielectricSpec[] | undefined;
  if (copper?.length) next.copperThickness = copper[0].thickness;
  if (copper && dielectrics && copper.every((layer) => Number.isFinite(layer?.thickness)) && dielectrics.every((item) => Number.isFinite(item?.thickness))) next.thickness = +(copper.reduce((sum, layer) => sum + layer.thickness, 0) + dielectrics.reduce((sum, item) => sum + item.thickness, 0)).toFixed(4);
  return next;
}
