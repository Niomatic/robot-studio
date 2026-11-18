import type { Board, ModuleLookup, PartInstance, Pcb, PinRef, Project } from './types';
import { MAX_PCB_COORDINATE, pcbConfiguration } from './pcbConfiguration';
import { validatePcbRoutingReferences } from './pcbRoutingRules';
import { validatePcbNetClassReferences } from './pcbNetClasses';
import { normalizePcbZones } from './pcbZones';

export const DEFAULT_BOARD_ID = 'PCB1';
const defaultBoard = (): Board => ({ id: DEFAULT_BOARD_ID, name: 'Main board' });
export const emptyBoardLayout = (width = 100, height = 80): Pcb => ({ width, height, placements: {}, traces: [], vias: [] });

/** Legacy projects have one implicit board, without a second copy of their copper. */
export function projectBoards(project: Project): Board[] {
  return project.boards?.length ? project.boards : [defaultBoard()];
}

export function boardById(project: Project, id?: string): Board {
  const boards = projectBoards(project);
  const board = id === undefined ? boards[0] : boards.find((board) => board.id === id);
  if (!board) throw new Error(`Board "${id}" does not exist. Boards: ${boards.map((board) => board.id).join(', ')}.`);
  return board;
}

export function boardLayout(project: Project, id?: string): Pcb {
  const board = boardById(project, id);
  if (board.id === projectBoards(project)[0].id) return project.pcb;
  if (!board.pcb) throw new Error(`Board ${board.id} has no PCB layout.`);
  return board.pcb;
}

export function boardOfPart(project: Project, partId: string): string | null {
  const part = project.parts.find((part) => part.id === partId);
  return part ? boardOfInstance(project, part, projectBoards(project)) : null;
}

/** The board a part is on: the one it names when that board exists, else the one whose layout places it. */
function boardOfInstance(project: Project, part: PartInstance, boards: Board[]): string | null {
  if (part.boardId && boards.some((board) => board.id === part.boardId)) return part.boardId;
  return boards.find((board) => boardLayout(project, board.id).placements[part.id])?.id ?? null;
}

export function partsForBoard(project: Project, boardId: string | null): PartInstance[] {
  if (boardId !== null) boardById(project, boardId);
  const boards = projectBoards(project);
  return project.parts.filter((part) => boardOfInstance(project, part, boards) === boardId);
}

/** A derived view for existing sheet/EDA functions; never store this as a project. */
export function projectForBoard(project: Project, boardId?: string | null): Project {
  const id = boardId === undefined ? boardById(project).id : boardId;
  const parts = partsForBoard(project, id);
  const ids = new Set(parts.map((part) => part.id));
  return {
    ...project, parts,
    nets: project.nets.map((net) => ({ ...net, nodes: net.nodes.filter((node) => ids.has(node.partId)) })).filter((net) => net.nodes.length),
    pcb: id === null ? emptyBoardLayout() : boardLayout(project, id),
  };
}

export interface InterBoardNet {
  netId: string;
  name: string;
  /** Null is the off-board/unassigned group, not another manufactured board. */
  endpoints: { boardId: string | null; pins: PinRef[] }[];
}

/** Shared electrical nets, not invented cable connectors or physical harness topology. */
export function interBoardNets(project: Project): InterBoardNet[] {
  const parts = new Set(project.parts.map((part) => part.id));
  return project.nets.flatMap((net) => {
    const groups = new Map<string | null, PinRef[]>();
    for (const node of net.nodes) {
      if (!parts.has(node.partId)) continue;
      const boardId = boardOfPart(project, node.partId);
      const pins = groups.get(boardId) ?? [];
      pins.push({ ...node });
      groups.set(boardId, pins);
    }
    return groups.size < 2 ? [] : [{ netId: net.id, name: net.name, endpoints: [...groups].map(([boardId, pins]) => ({ boardId, pins })) }];
  });
}

/** Remove copper whose net disappeared or no longer reaches any placed part here. */
export function pruneBoardCopper(project: Project, pcb: Pcb): void {
  const valid = new Set(project.nets.filter((net) => net.nodes.some((node) => pcb.placements[node.partId])).map((net) => net.id));
  pcb.traces = pcb.traces.filter((trace) => valid.has(trace.netId));
  pcb.vias = pcb.vias.filter((via) => valid.has(via.netId));
}

export function assignBoardParts(project: Project, partIds: string[], boardId: string | null, lookup: ModuleLookup): void {
  if (boardId !== null && typeof boardId !== 'string') throw new Error('boardId must be an existing board ID or null for unassigned.');
  if (boardId !== null) boardById(project, boardId);
  const selected = [...new Set(partIds)].map((id) => {
    const part = project.parts.find((part) => part.id === id);
    if (!part) throw new Error(`Part "${id}" does not exist.`);
    if (!lookup(part.moduleId)?.pins?.length) throw new Error(`${id} has no electrical pins and cannot belong to a board sheet.`);
    return part;
  });
  for (const part of selected) {
    const old = boardOfPart(project, part.id);
    if (old === boardId) { if (boardId) part.boardId = boardId; else delete part.schematicSheetId; continue; }
    const affected = new Set(project.nets.filter((net) => net.nodes.some((node) => node.partId === part.id)).map((net) => net.id));
    for (const board of projectBoards(project)) {
      const pcb = boardLayout(project, board.id);
      if (pcb.placements[part.id]) {
        delete pcb.placements[part.id];
        pcb.traces = pcb.traces.filter((trace) => !affected.has(trace.netId));
        pcb.vias = pcb.vias.filter((via) => !affected.has(via.netId));
      }
    }
    if (boardId === null) delete part.boardId;
    else part.boardId = boardId;
    delete part.schematicSheetId;
  }
}

function validLayout(pcb: Pcb | undefined): pcb is Pcb {
  if (!pcb || ![pcb.width, pcb.height].every((v) => Number.isFinite(v) && v >= 5 && v <= 1000) || !pcb.placements || typeof pcb.placements !== 'object' || Array.isArray(pcb.placements) || !Array.isArray(pcb.traces) || !Array.isArray(pcb.vias)) return false;
  const side = (value: unknown) => value === 'top' || value === 'bottom';
  let layers: string[];
  try { layers = pcbConfiguration(pcb).copperLayers; } catch { return false; }
  const point = (value: unknown) => Array.isArray(value) && value.length === 2 && value.every((at) => Number.isFinite(at) && Math.abs(at) <= MAX_PCB_COORDINATE);
  return Object.values(pcb.placements).every((value) => value && point([value.x, value.y]) && Number.isFinite(value.rotation) && side(value.side) && (value.locked === undefined || typeof value.locked === 'boolean'))
    && pcb.traces.every((trace) => trace && typeof trace.id === 'string' && typeof trace.netId === 'string' && layers.includes(trace.layer) && Number.isFinite(trace.width) && trace.width > 0 && trace.width <= 10 && Array.isArray(trace.points) && trace.points.length >= 2 && trace.points.every(point))
    && pcb.vias.every((via) => via && typeof via.id === 'string' && typeof via.netId === 'string' && point(via.at) && Number.isFinite(via.drill) && Number.isFinite(via.diameter) && via.drill > 0 && via.diameter > via.drill);
}

/** Load metadata and independent layouts, dropping only dangling references. */
export function normalizeBoards(project: Project, raw: unknown): void {
  if (raw !== undefined && !Array.isArray(raw)) throw new Error('Project boards must be a list.');
  const input = (raw ?? []) as unknown[];
  const result: Board[] = [];
  const seen = new Set<string>();
  for (const value of input) {
    const board = value as Partial<Board> | null;
    if (!board || typeof board.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(board.id) || typeof board.name !== 'string' || !board.name.trim() || board.name.trim().length > 120) throw new Error('A board needs a valid stable ID and a name of at most 120 characters.');
    if (board.id === 'unassigned') throw new Error('Board ID "unassigned" is reserved for off-board parts; use a different physical board ID.');
    if (seen.has(board.id)) throw new Error(`Board ID ${board.id} is repeated.`);
    seen.add(board.id);
    const record: Board = { id: board.id, name: board.name.trim(), ...(typeof board.description === 'string' ? { description: board.description } : {}) };
    if (board.sheets !== undefined) record.sheets = structuredClone(board.sheets);
    if (board.appearance !== undefined) record.appearance = structuredClone(board.appearance);
    if (board.id !== DEFAULT_BOARD_ID) {
      const pcb = board.pcb;
      if (!validLayout(pcb)) throw new Error(`Board ${board.id} has an invalid PCB layout; check its outline, placements, traces and vias.`);
      record.pcb = structuredClone(pcb);
    }
    result.push(record);
  }
  const first = result.find((board) => board.id === DEFAULT_BOARD_ID) ?? defaultBoard();
  if (input.length) project.boards = [first, ...result.filter((board) => board.id !== DEFAULT_BOARD_ID)];
  else delete project.boards;
  const boardIds = new Set(projectBoards(project).map((board) => board.id));
  const parts = new Map(project.parts.map((part) => [part.id, part]));
  for (const part of project.parts) if (part.boardId !== undefined && !boardIds.has(part.boardId)) delete part.boardId;
  const placed = new Set<string>();
  for (const board of projectBoards(project)) {
    const pcb = boardLayout(project, board.id);
    const configuration = pcbConfiguration(pcb);
    if (configuration.routing) pcb.routing = configuration.routing;
    if (configuration.netClasses) pcb.netClasses = configuration.netClasses;
    for (const id of Object.keys(pcb.placements)) {
      const part = parts.get(id);
      if (!part || placed.has(id) || (part.boardId && part.boardId !== board.id)) delete pcb.placements[id];
      else { placed.add(id); if (board.id !== DEFAULT_BOARD_ID) part.boardId = board.id; }
    }
    pruneBoardCopper(project, pcb);
    if (pcb.routing) validatePcbRoutingReferences(pcb.routing, projectForBoard(project, board.id).nets.map((net) => net.id));
    if (pcb.netClasses) validatePcbNetClassReferences(pcb.netClasses, projectForBoard(project, board.id).nets.map((net) => net.id));
    normalizePcbZones(pcb, projectForBoard(project, board.id).nets.map((net) => net.id));
    if (!validLayout(pcb)) throw new Error(`Board ${board.id} has an invalid PCB layout; check its coordinates, placements and copper.`);
  }
}
