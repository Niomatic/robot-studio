import type { PcbMaskColor } from '@core/pcbConfiguration';
import { copperLayerNames, DEFAULT_MASK_THICKNESS, DIELECTRIC_MATERIALS, type PcbCopperSpec, type PcbDielectricSpec, type PcbSilkColor } from '@core/pcbStack';
import type { StackupDraft } from '../boardConfigurationDraft';

/**
 * Editing a board's stack layer by layer (brief 156), pure: every function takes the drafted stack and returns a new one
 * with its four old fields worked out again. Layers are added and removed where they are; the top and the bottom copper
 * stay — a board becomes single-sided by choice, not by deleting its bottom.
 */
export type StackRow =
  | { kind: 'silk'; side: 'top' | 'bottom' }
  | { kind: 'mask'; side: 'top' | 'bottom' }
  | { kind: 'copper'; index: number }
  | { kind: 'dielectric'; index: number };

/** The rows of the stack from the top silkscreen to the bottom one, as a board house draws it. */
export function stackRows(stack: StackupDraft): StackRow[] {
  const copper = stack.copper.flatMap((_, index): StackRow[] => [{ kind: 'copper', index }, ...(index < stack.dielectrics.length ? [{ kind: 'dielectric' as const, index }] : [])]);
  // A single-sided board's substrate lies under its copper on the top, over it on the bottom.
  const ordered = stack.copperLayers === 1 && stack.side === 'bottom' ? [copper[1], copper[0]] : copper;
  return [{ kind: 'silk', side: 'top' }, { kind: 'mask', side: 'top' }, ...ordered, { kind: 'mask', side: 'bottom' }, { kind: 'silk', side: 'bottom' }];
}

const round = (value: number) => +value.toFixed(4);
/** The four old fields, worked out from the layers. */
function settle(stack: StackupDraft): StackupDraft {
  const next = { ...stack, copperLayers: stack.copper.length, copperThickness: stack.copper[0].thickness, thickness: round(stack.copper.reduce((sum, layer) => sum + layer.thickness, 0) + stack.dielectrics.reduce((sum, item) => sum + item.thickness, 0)), solderMaskColor: stack.masks.top?.color ?? stack.masks.bottom?.color ?? stack.solderMaskColor };
  if (next.copperLayers !== 1) delete next.side;
  return next;
}

const fr4 = (thickness: number, kind: 'core' | 'prepreg'): PcbDielectricSpec => ({ thickness: round(thickness), kind, material: 'FR4', epsilon: DIELECTRIC_MATERIALS[0].epsilon, lossTangent: DIELECTRIC_MATERIALS[0].lossTangent });
const oneOz: PcbCopperSpec = { thickness: .035, use: 'signal' };

/** A new copper layer under copper `index`: the dielectric below it is split in two around it, the total kept where it can be. */
export function addLayerBelow(stack: StackupDraft, index: number): StackupDraft {
  if (stack.copperLayers === 1 || index >= stack.copper.length - 1) throw new Error('A layer is added between two copper layers: under the top or an inner one.');
  const split = stack.dielectrics[index], half = (split.thickness - oneOz.thickness) / 2, each = half >= .05 ? half : .1;
  return keepTotal(stack.thickness, settle({ ...stack,
    copper: [...stack.copper.slice(0, index + 1), { ...oneOz }, ...stack.copper.slice(index + 1)],
    dielectrics: [...stack.dielectrics.slice(0, index), { ...split, thickness: round(each) }, fr4(each, split.kind === 'core' ? 'prepreg' : 'core'), ...stack.dielectrics.slice(index + 1)] }));
}

/** The dielectrics scaled back to the board's total where none of them would become thinner than a prepreg can be. */
function keepTotal(total: number, stack: StackupDraft): StackupDraft {
  const copper = stack.copper.reduce((sum, layer) => sum + layer.thickness, 0), dielectric = stack.dielectrics.reduce((sum, item) => sum + item.thickness, 0);
  const factor = (total - copper) / dielectric;
  return factor > 0 && stack.dielectrics.every((item) => item.thickness * factor >= .05) ? scaleStack(stack, total) : stack;
}

/** Two new inner layers in the middle of the stack: what a board house adds to go from 2 to 4, 4 to 6 … */
export function addLayerPair(stack: StackupDraft): StackupDraft {
  if (stack.copperLayers === 1) return setTwoSided(stack);
  const middle = Math.floor((stack.copper.length - 1) / 2), next = addLayerBelow(addLayerBelow(stack, middle), middle + 1);
  // Built as board houses build a multilayer: prepreg on the outside, cores and prepregs alternating inward, the board's
  // thickness shared evenly between them where each can be at least 0.05 mm.
  const even = (stack.thickness - next.copper.reduce((sum, layer) => sum + layer.thickness, 0)) / next.dielectrics.length;
  return settle({ ...next, dielectrics: next.dielectrics.map((item, i) => ({ ...item, kind: i % 2 ? 'core' : 'prepreg', ...(even >= .05 ? { thickness: round(even) } : {}) })) });
}

/** An inner layer taken out: the dielectrics on its two sides become one, as thick as the three were. */
export function removeLayer(stack: StackupDraft, index: number): StackupDraft {
  if (index <= 0 || index >= stack.copper.length - 1) throw new Error('The top and the bottom copper stay; a board is made single-sided by choice.');
  const above = stack.dielectrics[index - 1], below = stack.dielectrics[index];
  return settle({ ...stack,
    copper: stack.copper.filter((_, i) => i !== index),
    dielectrics: [...stack.dielectrics.slice(0, index - 1), { ...above, thickness: round(above.thickness + stack.copper[index].thickness + below.thickness) }, ...stack.dielectrics.slice(index + 1)] });
}

/** One copper layer on one side: the substrate keeps the board's thickness; the bare side has no mask or silkscreen. */
export function setSingleSided(stack: StackupDraft, side: 'top' | 'bottom'): StackupDraft {
  const copper = stack.copper[side === 'top' ? 0 : stack.copper.length - 1], mask = stack.masks[side] ?? stack.masks.top ?? stack.masks.bottom ?? { color: stack.solderMaskColor, thickness: DEFAULT_MASK_THICKNESS };
  return settle({ ...stack, side, copper: [{ ...copper }], dielectrics: [fr4(stack.thickness - copper.thickness, 'core')],
    masks: side === 'top' ? { top: mask, bottom: null } : { top: null, bottom: mask },
    silkscreen: { top: stack.silkscreen.top ?? stack.silkscreen.bottom ?? 'white', bottom: null } });
}

/** Copper on both sides and nothing between: a single-sided board gains its other side, a multilayer loses its inner layers. */
export function setTwoSided(stack: StackupDraft): StackupDraft {
  const top = stack.copper[0], bottom = stack.copperLayers === 1 ? { ...top } : stack.copper[stack.copper.length - 1];
  const core = Math.max(.1, stack.thickness - top.thickness - bottom.thickness);
  const mask = stack.masks.top ?? stack.masks.bottom ?? { color: stack.solderMaskColor, thickness: DEFAULT_MASK_THICKNESS };
  return settle({ ...stack, copper: [{ ...top }, { ...bottom }], dielectrics: [fr4(core, 'core')],
    masks: { top: stack.masks.top ?? mask, bottom: stack.masks.bottom ?? mask },
    silkscreen: { top: stack.silkscreen.top, bottom: stack.copperLayers === 1 ? stack.silkscreen.top : stack.silkscreen.bottom } });
}

export const editCopper = (stack: StackupDraft, index: number, patch: Partial<PcbCopperSpec>): StackupDraft => settle({ ...stack, copper: stack.copper.map((layer, i) => i === index ? { ...layer, ...patch } : layer) });
export const editDielectric = (stack: StackupDraft, index: number, patch: Partial<PcbDielectricSpec>): StackupDraft => settle({ ...stack, dielectrics: stack.dielectrics.map((item, i) => i === index ? { ...item, ...patch } : item) });
export const editMask = (stack: StackupDraft, side: 'top' | 'bottom', mask: { color: PcbMaskColor; thickness?: number } | null): StackupDraft => settle({ ...stack, masks: { ...stack.masks, [side]: mask && { thickness: DEFAULT_MASK_THICKNESS, ...stack.masks[side], ...mask } } });
export const editSilk = (stack: StackupDraft, side: 'top' | 'bottom', color: PcbSilkColor | null): StackupDraft => settle({ ...stack, silkscreen: { ...stack.silkscreen, [side]: color } });

/** The dielectrics scaled so that the board is `total` thick: what entering a total thickness means for a stack. */
export function scaleStack(stack: StackupDraft, total: number): StackupDraft {
  const copper = stack.copper.reduce((sum, layer) => sum + layer.thickness, 0), dielectric = stack.dielectrics.reduce((sum, item) => sum + item.thickness, 0);
  if (!Number.isFinite(total) || total <= copper || dielectric <= 0) return { ...stack, thickness: total };
  const factor = (total - copper) / dielectric;
  return settle({ ...stack, dielectrics: stack.dielectrics.map((item) => ({ ...item, thickness: round(item.thickness * factor) })) });
}

/** What the layer of a row is called, as the board's layer list names it. */
export function copperName(stack: StackupDraft, index: number): string {
  const layer = copperLayerNames(stack.copperLayers, stack.side)[index];
  return layer === 'top' ? 'Top copper' : layer === 'bottom' ? 'Bottom copper' : 'Inner ' + layer.slice(5);
}
