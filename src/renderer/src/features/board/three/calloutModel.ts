import { boardLayout } from '@core/boards';
import { pcbPads } from '@core/pcb';
import { codeEntry } from '@core/sketch';
import type { ModuleLookup, Project } from '@core/types';

/** What the leader line over a selected component says (brief 169): who it is, what it is, a few facts, and where its code is. */
export interface ComponentCallout {
  id: string; title: string; detail: string; facts: string[]; locked: boolean;
  /** The file its code opens on, for a component that is programmed. */
  code?: { path: string; files: number };
}

/** The few things worth reading at a glance about a placed component: its side, its pads, its nets, its lock. */
export function componentCallout(project: Project, lookup: ModuleLookup, boardId: string, partId: string): ComponentCallout | null {
  const part = project.parts.find((item) => item.id === partId), def = part && lookup(part.moduleId);
  const placement = boardLayout(project, boardId).placements[partId];
  if (!part || !def || !placement) return null;
  const pads = pcbPads(project, lookup, boardId).filter((pad) => pad.partId === partId);
  const nets = new Set(pads.flatMap((pad) => (pad.netId ? [pad.netId] : [])));
  const facts = [placement.side === 'bottom' ? 'Bottom' : 'Top', `${pads.length} pad${pads.length === 1 ? '' : 's'}`, ...(pads.length ? [`${nets.size} net${nets.size === 1 ? '' : 's'}`] : [])];
  return { id: partId, title: part.name, detail: def.name, facts, locked: !!placement.locked, ...(def.programmable ? { code: codeEntry(project, partId, def) } : {}) };
}
