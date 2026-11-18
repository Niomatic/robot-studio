import { boardById, boardLayout, projectForBoard } from '../boards';
import { attachPcbZoneFill, normalizePcbKeepout, normalizePcbZone, type PcbKeepout, type PcbZone, type PcbZoneFill } from '../pcbZones';
import type { ModuleLookup, Project } from '../types';

type ZoneInput = Pick<PcbZone, 'id' | 'netId' | 'layer' | 'polygon'> & Partial<Omit<PcbZone, 'id' | 'netId' | 'layer' | 'polygon'>>;
type KeepoutInput = Pick<PcbKeepout, 'id' | 'layers' | 'polygon'> & Partial<Omit<PcbKeepout, 'id' | 'layers' | 'polygon'>>;
export type PcbZoneCommand = (
  | { type: 'pcb.zone.set'; zone: ZoneInput; expected?: PcbZone | null }
  | { type: 'pcb.zone.remove'; id: string; expected?: PcbZone }
  | { type: 'pcb.zone.lock'; id: string; locked: boolean; expected?: PcbZone }
  | { type: 'pcb.keepout.set'; keepout: KeepoutInput; expected?: PcbKeepout | null }
  | { type: 'pcb.keepout.remove'; id: string; expected?: PcbKeepout }
  | { type: 'pcb.keepout.lock'; id: string; locked: boolean; expected?: PcbKeepout }
  | { type: 'pcb.zoneFill.set'; fill: PcbZoneFill; expectedSource: string }
  /** When KiCad fills the regions again (brief 158): only when asked ('manual', the default) or after every change. */
  | { type: 'pcb.regions.rebuild'; mode: 'manual' | 'auto' }
) & { projectId?: string; boardId?: string };

/** Physical board regions use the same guarded canonical commands as footprints and copper. */
export function applyPcbZoneCommand(project: Project, command: PcbZoneCommand, lookup: ModuleLookup): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The project changed before the PCB region edit. Refresh the board.');
  const boardId = boardById(project, command.boardId).id, pcb = boardLayout(project, boardId);
  if (command.type === 'pcb.regions.rebuild') {
    if (command.mode !== 'manual' && command.mode !== 'auto') throw new Error('Regions are rebuilt manual (when asked) or auto (after every change).');
    if (command.mode === 'auto') pcb.regionRebuild = 'auto'; else delete pcb.regionRebuild;
    return { boardId, rebuild: command.mode };
  }
  if (command.type === 'pcb.zoneFill.set') {
    attachPcbZoneFill(project, lookup, command.fill, command.expectedSource, boardId);
    return { boardId, zones: pcb.zoneFill!.zones.length, polygons: pcb.zoneFill!.zones.reduce((sum, zone) => sum + zone.polygons.length, 0) };
  }
  const zoneCommand = command.type.startsWith('pcb.zone.');
  const normalize = (value: unknown): PcbZone | PcbKeepout => zoneCommand ? normalizePcbZone(value, pcb) : normalizePcbKeepout(value, pcb);
  const values: (PcbZone | PcbKeepout)[] = zoneCommand ? pcb.zones ?? [] : pcb.keepouts ?? [];
  const setting = command.type === 'pcb.zone.set' || command.type === 'pcb.keepout.set';
  const incoming = setting ? normalize(command.type === 'pcb.zone.set' ? command.zone : command.keepout) : undefined;
  const id = incoming?.id ?? ('id' in command ? command.id : ''), current = values.find((value) => value.id === id);
  if (command.expected !== undefined) {
    const expected = command.expected === null ? undefined : normalize(command.expected);
    if (JSON.stringify(current) !== JSON.stringify(expected)) throw new Error(`PCB region ${id} changed since it was read. Refresh the selection.`);
  }
  let next: (PcbZone | PcbKeepout)[];
  if (incoming) {
    if (current?.locked && JSON.stringify(incoming) !== JSON.stringify(current)) throw new Error(`PCB region ${id} is locked. Unlock it before editing.`);
    if (!current && values.length >= 256) throw new Error('This board already has 256 regions of this kind.');
    if ((zoneCommand ? pcb.keepouts : pcb.zones)?.some((other) => other.id === id)) throw new Error(`PCB region ID ${id} is already used.`);
    if (zoneCommand && !projectForBoard(project, boardId).nets.some((net) => net.id === (incoming as PcbZone).netId)) throw new Error('A copper zone must use an existing net on its physical board.');
    next = current ? values.map((value) => value.id === id ? incoming : value) : [...values, incoming];
  } else {
    if (!current) throw new Error(`PCB region ${id} no longer exists on this board.`);
    if (command.type === 'pcb.zone.remove' || command.type === 'pcb.keepout.remove') {
      if (current.locked) throw new Error(`PCB region ${id} is locked. Unlock it before removing.`);
      next = values.filter((value) => value.id !== id);
    } else if (command.type === 'pcb.zone.lock' || command.type === 'pcb.keepout.lock') {
      if (typeof command.locked !== 'boolean') throw new Error('A PCB region position lock must be true or false.');
      const value = { ...current }; if (command.locked) value.locked = true; else delete value.locked;
      next = values.map((item) => item.id === id ? value : item);
    } else throw new Error('Unsupported PCB region command.');
  }
  if (zoneCommand) pcb.zones = next as PcbZone[]; else pcb.keepouts = next as PcbKeepout[];
  return { boardId, id, ...(incoming ? zoneCommand ? { zone: incoming } : { keepout: incoming } : 'locked' in command ? { locked: command.locked } : {}) };
}
