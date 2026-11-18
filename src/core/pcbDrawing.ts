import { pcbPads } from './pcb';
import { pcbConfiguration } from './pcbConfiguration';
import { resolvedFootprint } from './pcbFootprint';
import { normalizePcbGraphic, textLength, type PcbGraphic } from './pcbGraphics';
import type { ModuleLookup, Project } from './types';

/**
 * The fabrication drawing a board house reads beside the Gerbers (brief 159): the outline's width and height dimensioned,
 * and notes of what the board itself says — its stack, copper, mask, silkscreen, the finest copper and the holes. Nothing
 * is assumed that the board does not hold: no finish, no tolerance, no material it was not given.
 */

/** Ids the generator owns: made again each time, so a person's own dimensions and notes are never touched. */
export const isGeneratedDrawing = (id: string): boolean => id === 'DIM_BOARD_W' || id === 'DIM_BOARD_H' || /^FAB_NOTE(_\d+|S)$/.test(id);

const mm = (value: number) => `${+value.toFixed(3)} mm`;
const oz = (thickness: number) => `${+(thickness / .035).toFixed(1)} oz`;

/** The notes, one line each, in a board house's order. */
export function fabricationNotes(project: Project, lookup: ModuleLookup): string[] {
  const pcb = project.pcb, config = pcbConfiguration(pcb), stack = config.stackup.stack;
  const copper = stack.copper, outer = copper[0], inner = copper.slice(1, -1);
  const materials = [...new Set(stack.dielectrics.map((layer) => layer.material))].join(', ') || 'none';
  const shape = pcb.outline?.points ? 'its own outline, see drawing' : pcb.outline?.corner ? `rounded corners R${+pcb.outline.corner.toFixed(3)} mm` : 'rectangular';
  const cutouts = pcb.outline?.cutouts?.length ?? 0;
  const pads = pcbPads(project, lookup);
  const plated = [...pcb.vias.map((via) => via.drill), ...pads.filter((pad) => pad.drill > 0).map((pad) => pad.drill)];
  const footprintHoles = Object.keys(pcb.placements).flatMap((id) => { const part = project.parts.find((item) => item.id === id), def = part && lookup(part.moduleId); return def ? resolvedFootprint(def).holes.map((hole) => hole.diameter) : []; });
  const unplated = [...config.holes.map((hole) => hole.diameter), ...footprintHoles];
  const finest = Math.min(config.rules.signalWidth, ...pcb.traces.map((trace) => trace.width));
  const side = (key: 'top' | 'bottom') => `${key} ${stack.masks[key]?.color ?? 'none'}`;
  const ink = (key: 'top' | 'bottom') => `${key} ${stack.silkscreen[key] ?? 'none'}`;
  return [
    `Board ${mm(pcb.width)} × ${mm(pcb.height)}, ${shape}${cutouts ? `, ${cutouts} cutout${cutouts > 1 ? 's' : ''}` : ''}.`,
    `${copper.length} copper layer${copper.length > 1 ? 's' : ''}, ${mm(stack.thickness)} thick; dielectric ${materials}.`,
    `Copper ${oz(outer.thickness)} outer${inner.length ? `, ${[...new Set(inner.map((layer) => oz(layer.thickness)))].join(' / ')} inner` : ''}.`,
    `Solder mask ${side('top')}, ${side('bottom')}; silkscreen ${ink('top')}, ${ink('bottom')}.`,
    `Finest track ${mm(finest)}, clearance ${mm(config.rules.clearance)}, edge clearance ${mm(config.rules.edgeClearance)}.`,
    `${plated.length} plated hole${plated.length === 1 ? '' : 's'}${plated.length ? `, smallest ${mm(Math.min(...plated))}` : ''}; ${unplated.length} non-plated${unplated.length ? `, smallest ${mm(Math.min(...unplated))}` : ''}.`,
    'Dimensions in mm. Build to the Gerber, drill and ODB++ files of this package.',
  ].map((line, i) => `${i + 1}. ${line}`);
}

/** The generated part of the drawing: two dimensions round the outline, and the notes under the board. */
export function fabricationDrawing(project: Project, lookup: ModuleLookup): PcbGraphic[] {
  const pcb = project.pcb, height = 1.2, step = 2.4, top = pcb.height + 8;
  const at = (line: string, size: number, y: number) => [+(textLength({ text: line, height: size }) / 2).toFixed(3), +y.toFixed(3)] as [number, number];
  const notes = fabricationNotes(project, lookup);
  const raw: unknown[] = [
    { id: 'DIM_BOARD_W', layer: 'drawing', kind: 'dimension', from: [0, 0], to: [pcb.width, 0], offset: 6, height: 1.5 },
    { id: 'DIM_BOARD_H', layer: 'drawing', kind: 'dimension', from: [0, pcb.height], to: [0, 0], offset: 6, height: 1.5 },
    { id: 'FAB_NOTES', layer: 'drawing', kind: 'text', at: at('FABRICATION NOTES', 1.6, top), text: 'FABRICATION NOTES', height: 1.6 },
    ...notes.map((line, i) => ({ id: `FAB_NOTE_${i + 1}`, layer: 'drawing', kind: 'text', at: at(line, height, top + 3 + i * step), text: line, height })),
  ];
  return raw.map((graphic) => normalizePcbGraphic(graphic, pcb));
}
