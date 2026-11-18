import { createHash } from 'node:crypto';
import { isSmdPad, silkMarkBox, silkTextStroke, uprightMark, type PcbSilkMark, type ResolvedPcbFootprint } from '@core/pcbFootprint';
import type { PcbPadOverride } from '@core/pcbPadOverrides';
import type { Vec2 } from '@core/types';
import { nativeModelTransform } from './modelTransform';

export const quote = (text: string): string => JSON.stringify(text);
const number = (value: number): string => String(+value.toFixed(6));
const uuid = (key: string): string => {
  const hex = createHash('sha256').update(key).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

export interface FootprintInstance {
  reference: string; value: string; x: number; y: number; rotation: number; bottom: boolean;
  nets: Map<string, { id: number; name: string }>;
}

function referencePosition(f: ResolvedPcbFootprint, reference: string): Vec2 {
  const halfWidth = reference.length * .4 + .25, halfHeight = .75;
  const marks = (f.silkMarks ?? []).map(silkMarkBox).map(([x0, y0, x1, y1]) => ({ at: [(x0 + x1) / 2, (y0 + y1) / 2] as Vec2, w: (x1 - x0) / 2 + .2, h: (y1 - y0) / 2 + .2 }));
  const obstacles = [...f.pads.map((pad) => ({ at: pad.at, w: pad.size[0] / 2 + .25, h: pad.size[1] / 2 + .25 })), ...f.holes.map((hole) => ({ at: hole.at, w: hole.diameter / 2 + .25, h: hole.diameter / 2 + .25 })), ...marks];
  const candidates: Vec2[] = [[0, 0], [0, f.height / 2 + 2], [0, -f.height / 2 - 2], [f.width / 2 + halfWidth + 1, 0], [-f.width / 2 - halfWidth - 1, 0]];
  const clear = (point: Vec2) => obstacles.every((obstacle) => Math.abs(point[0] - obstacle.at[0]) > halfWidth + obstacle.w || Math.abs(point[1] - obstacle.at[1]) > halfHeight + obstacle.h);
  const chosen = candidates.find(clear);
  if (!chosen) throw new Error(`No clear reference label position is available for ${reference}. Review its footprint annotation space.`);
  return chosen;
}

/**
 * Canonical top-side footprint and its native flipped/rotated instance use the same data. A pad's own mask and paste
 * (brief 159) are written into both, so the library copy stays the instance's and its name changes with them.
 */
export function footprintText(f: ResolvedPcbFootprint, name: string, models: string[], instance?: FootprintInstance, properties: Record<string, string> = {}, own: Record<string, PcbPadOverride> = {}): string {
  const bottom = instance?.bottom ?? false;
  const angle = instance ? instance.rotation + (bottom ? 180 : 0) : 0;
  const side = bottom ? 'B' : 'F';
  // KiCad flips local Y and adds180deg for the same bottom-X mirror used by padPosition.
  const xy = (p: Vec2) => `${number(p[0])} ${number(bottom ? p[1] : -p[1])}`;
  const line = (a: Vec2, b: Vec2, layer: string, width: number) => `(fp_line (start ${xy(a)}) (end ${xy(b)}) (stroke (width ${width}) (type default)) (layer "${side}.${layer}"))`;
  const reference = instance?.reference ?? 'REF**';
  const property = (key: string, value: string, at: Vec2, layer: string) => `(property ${quote(key)} ${quote(value)} (at ${xy(at)} ${angle}) (layer "${side}.${layer}") (effects (font (size 1 1) (thickness 0.15))${bottom ? ' (justify mirror)' : ''}))`;
  const rows = [
    `(footprint ${quote(instance ? `RobotStudio:${name}` : name)} (version 20241229) (generator "robot_studio") (layer "${side}.Cu")`,
    ...(instance ? [`(uuid ${uuid(reference)}) (at ${number(instance.x)} ${number(instance.y)} ${number(angle)})`] : []),
    property('Reference', reference, instance && f.pads.length ? referencePosition(f, reference) : [0, f.height / 2 + 2], f.pads.length ? 'SilkS' : 'Fab'),
    property('Value', instance?.value ?? name, [0, -f.height / 2 - 2], 'Fab'),
    '(property "Description" "Carrier mating interface" (at 0 0) (layer "F.Fab") (hide yes) (effects (font (size 1 1) (thickness 0.15))))',
    ...Object.entries(properties).map(([key, value]) => `(property ${quote(key)} ${quote(value)} (at 0 0) (layer "${side}.Fab") (hide yes) (effects (font (size 1 1) (thickness 0.15))))`),
    f.pads.length ? (f.pads.every(isSmdPad) ? '(attr smd)' : '(attr through_hole)') : '(attr board_only exclude_from_pos_files exclude_from_bom)',
    ...(f.silk ?? []).flatMap((outline) => outline.slice(1).map((point, i) => line(outline[i], point, 'SilkS', .12))),
    ...(f.silkMarks ?? []).map((mark) => instance ? uprightMark(mark, { rotation: instance.rotation, side: bottom ? 'bottom' : 'top' }) : mark)
      .map((mark) => silkMark(mark, xy, side, bottom ? (instance?.rotation ?? 0) - (mark.kind === 'text' ? mark.rotation ?? 0 : 0) : angle + (mark.kind === 'text' ? mark.rotation ?? 0 : 0), bottom)),
    ...f.courtyard.map((point, i) => line(point, f.courtyard[(i + 1) % f.courtyard.length], 'CrtYd', .05)),
    ...[[-f.width / 2, -f.height / 2], [f.width / 2, -f.height / 2], [f.width / 2, f.height / 2], [-f.width / 2, f.height / 2]].map((point, i, points) => line(point as Vec2, points[(i + 1) % points.length] as Vec2, 'Fab', .1)),
  ];
  for (const pad of f.pads) {
    const net = instance?.nets.get(pad.number);
    // A surface-mount land is copper, mask opening and paste on the component's side; a rounded rectangle keeps its ratio.
    // A pad covered by mask has no mask layer, one without paste no paste layer; their own margins are KiCad's local ones.
    const smd = isSmdPad(pad), round = pad.shape === 'rect' && !!pad.corner, mine = own[pad.number] ?? {};
    const mask = mine.mask, paste = pad.paste === false ? false : mine.paste;
    const layers = smd ? [`"${side}.Cu"`, ...(mask === false ? [] : [`"${side}.Mask"`]), ...(paste === false ? [] : [`"${side}.Paste"`])] : ['"*.Cu"', ...(mask === false ? [] : ['"*.Mask"'])];
    const margins = `${typeof mask === 'number' ? ` (solder_mask_margin ${number(mask)})` : ''}${smd && typeof paste === 'number' ? ` (solder_paste_margin ${number(paste)})` : ''}`;
    rows.push(`(pad ${quote(pad.number)} ${smd ? 'smd' : 'thru_hole'} ${round ? 'roundrect' : pad.shape} (at ${xy(pad.at)} ${number(angle)}) (size ${number(pad.size[0])} ${number(pad.size[1])})${smd ? '' : ` (drill ${number(pad.drill)})`} (layers ${layers.join(' ')})${round ? ` (roundrect_rratio ${number(pad.corner!)})` : ''}${margins}${net ? ` (net ${net.id} ${quote(net.name)})` : ''}${instance ? ` (uuid ${uuid(`${reference}:pad:${pad.number}`)})` : ''})`);
  }
  for (const hole of f.holes) rows.push(`(pad "" np_thru_hole circle (at ${xy(hole.at)} ${number(angle)}) (size ${number(hole.diameter)} ${number(hole.diameter)}) (drill ${number(hole.diameter)}) (layers "*.Cu" "*.Mask")${instance ? ` (uuid ${uuid(`${reference}:hole:${hole.id}`)})` : ''})`);
  f.models.forEach((model, index) => {
    const vector = (values: readonly number[]) => values.map(number).join(' ');
    const native = nativeModelTransform(model);
    rows.push(`(model ${quote(models[index])} (offset (xyz ${vector(native.offset)})) (scale (xyz 1 1 1)) (rotate (xyz ${vector(native.rotation)})))`);
  });
  return rows.join('\n  ') + '\n)\n';
}

/**
 * One silkscreen mark as KiCad 10 saves it in a footprint (brief 168). A text's angle is KiCad's absolute one: on the bottom
 * the part is mirrored, so its texts turn the other way and read from below (KiCad's mirrored text), as a bottom graphic does.
 */
function silkMark(mark: PcbSilkMark, xy: (p: Vec2) => string, side: 'F' | 'B', textAngle: number, bottom: boolean): string {
  const layer = `(layer "${side}.SilkS")`;
  switch (mark.kind) {
    case 'text': {
      const justify = [mark.align === 'left' ? 'left' : mark.align === 'right' ? 'right' : '', bottom ? 'mirror' : ''].filter(Boolean).join(' ');
      return `(fp_text user ${quote(mark.text)} (at ${xy(mark.at)} ${number(textAngle)}) ${layer} (effects (font (size ${number(mark.size)} ${number(mark.size)}) (thickness ${number(silkTextStroke(mark.size))}))${justify ? ` (justify ${justify})` : ''}))`;
    }
    case 'fill': return `(fp_poly (pts ${mark.points.map((point) => `(xy ${xy(point)})`).join(' ')}) (stroke (width 0) (type solid)) (fill yes) ${layer})`;
    case 'dot': return `(fp_circle (center ${xy(mark.at)}) (end ${xy([mark.at[0] + mark.radius, mark.at[1]])}) (stroke (width 0) (type solid)) (fill yes) ${layer})`;
  }
}

export function footprintName(f: ResolvedPcbFootprint, models: string[], properties: Record<string, string> = {}, own: Record<string, PcbPadOverride> = {}): string {
  const identity = footprintText(f, 'template', models, undefined, properties, own);
  const hash = createHash('sha256').update(identity).digest('hex').slice(0, 12);
  return `${f.name ?? 'CarrierInterface'}_${hash}`;
}
