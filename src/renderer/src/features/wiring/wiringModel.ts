import { partsForBoard, projectBoards } from '@core/boards';
import { sheetNets, type End, type SheetNet, type Sym } from '@core/schematicDrawing';
import type { ModuleLookup, Net, Project } from '@core/types';
import type { SchematicBus } from '@core/schematicBuses';
import { AUTO_NET } from '@/ui/netColor';

/** What the wiring sheet draws: the core's drawing of the sheet (core/schematicDrawing.ts), with the colours of the theme. */
export { endOf, pinKey, sheetExtent, sheetSymbols, wiredPins, type End, type SheetLink, type Sym } from '@core/schematicDrawing';

export interface NetView extends SheetNet {
  color: string;
  /** What the label at a pin says. */
  label(end: End): string;
}

export interface ConnectionEndpoint { board: string; part: string; pin: string }

/** Live agent edits can remove a board or move a part while a connection form is open. */
export function currentConnectionEndpoint(project: Project, lookup: ModuleLookup, value: ConnectionEndpoint): ConnectionEndpoint {
  const board = value.board === 'unassigned' || projectBoards(project).some((item) => item.id === value.board) ? value.board : 'unassigned';
  const parts = partsForBoard(project, board === 'unassigned' ? null : board);
  const part = board === value.board && parts.some((item) => item.id === value.part) ? value.part : '';
  const pins = lookup(parts.find((item) => item.id === part)?.moduleId ?? '')?.pins ?? [];
  const pin = pins.some((item) => item.id === value.pin) ? value.pin : '';
  return { board, part, pin };
}

/** Electrical identities stay global; only their local drawing is routed here. */
export function netViews(project: Project, lookup: ModuleLookup, symbols: Sym[], buses?: SchematicBus[]): NetView[] {
  return sheetNets(project, lookup, symbols, buses).map((view) => ({ ...view, color: view.supply ? 'var(--sch-power)' : 'var(--sch-wire)', label: () => view.labelText }));
}

/** How a net is called in a list: its name, or "A → B" for a two-pin net nobody named. */
export const netTitle = (net: Net): string => (AUTO_NET.test(net.name) && net.nodes.length === 2 ? `${net.nodes[0].partId}.${net.nodes[0].pinId} → ${net.nodes[1].partId}.${net.nodes[1].pinId}` : net.name);
