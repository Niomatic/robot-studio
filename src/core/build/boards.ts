import { boardOfPart, projectBoards, projectForBoard } from '../boards';
import { pcbPads, ratsnest } from '../pcb';
import { pcbConfiguration } from '../pcbConfiguration';
import type { ModuleDef, ModuleLookup, PcbSide, Project } from '../types';
import { slug } from './make';
import { programItems, type ProgramItem } from './program';

/**
 * The circuit boards of the robot (briefs 174, 214), each through the three things that make it, in order: it is
 * ordered from a board house, its parts are soldered on, and it is checked before it goes into the robot. They are made
 * in the Make step, beside the custom parts; its controllers are programmed in the step after it. Read from the design;
 * nothing here is typed in.
 */

export type BoardPhase = 'order' | 'assemble' | 'test';
export const BOARD_PHASES: BoardPhase[] = ['order', 'assemble', 'test'];
export const PHASE_LABEL: Record<BoardPhase, string> = { order: 'Order', assemble: 'Assemble', test: 'Test' };
/** What each phase is, in a line. */
export const PHASE_WHAT: Record<BoardPhase, string> = { order: 'The bare board, from a board house', assemble: 'Its parts soldered on, by hand or by an assembler', test: 'Checked with a multimeter before it goes into the robot' };

export interface BoardFacts {
  width: number;
  height: number;
  /** Copper layers of its stack. */
  layers: number;
  /** Parts on the board, and connections still open on it. */
  placed: number;
  open: number;
  traces: number;
  vias: number;
}

/** How a part is put on its board: lands on the surface, leads through holes, or a bought module on its headers. */
export type Mount = 'smd' | 'tht' | 'module';
export const MOUNT_LABEL: Record<Mount, string> = { smd: 'Surface-mount', tht: 'Through-hole', module: 'Module on headers' };

export interface BoardPartLine {
  moduleId: string;
  name: string;
  quantity: number;
  refs: string[];
  mount: Mount;
  side: PcbSide;
}

/** A supply or ground of the board, and the test points it can be measured at. */
export interface BoardRail {
  net: string;
  kind: 'ground' | 'power';
  /** Designators of the test points on it. */
  at: string[];
}

export interface BoardPlan {
  id: string;
  name: string;
  /** Its folder in the build: designator and name. */
  folder: string;
  /** Null while nothing is placed on it. */
  facts: BoardFacts | null;
  /** What is soldered onto it, by kind of part and side. */
  parts: BoardPartLine[];
  rails: BoardRail[];
  /** Every test point on it with its net. */
  testPoints: { ref: string; net: string }[];
  /** The controllers that sit on it. */
  controllers: ProgramItem[];
}

/** A bought board that carries a circuit of its own sits on headers; anything else is soldered by its pads. */
const MODULES = new Set(['controller', 'driver', 'sensor', 'power', 'comms', 'display']);

function mountOf(def: ModuleDef | undefined, drills: number[]): Mount {
  if (def && MODULES.has(def.category)) return 'module';
  return drills.length && drills.every((d) => d === 0) ? 'smd' : 'tht';
}

function boardPlan(project: Project, lookup: ModuleLookup, id: string, name: string, controllers: ProgramItem[]): BoardPlan {
  const own = projectForBoard(project, id);
  const { pcb } = own;
  const placed = Object.keys(pcb.placements);
  const pads = placed.length ? pcbPads(own, lookup) : [];

  const lines = new Map<string, BoardPartLine>();
  const testPoints: BoardPlan['testPoints'] = [];
  for (const part of own.parts) {
    const at = pcb.placements[part.id];
    if (!at) continue;
    const def = lookup(part.moduleId);
    const mine = pads.filter((p) => p.partId === part.id);
    // A test pad is copper of the board itself: nothing is soldered there, something is measured.
    if (def?.boardLand) {
      testPoints.push({ ref: part.id, net: mine.find((p) => p.net)?.net ?? '' });
      continue;
    }
    const key = `${part.moduleId}|${at.side}`;
    const line = lines.get(key) ?? { moduleId: part.moduleId, name: def?.name ?? part.moduleId, quantity: 0, refs: [], mount: mountOf(def, mine.map((p) => p.drill)), side: at.side };
    line.quantity++;
    line.refs.push(part.id);
    lines.set(key, line);
  }

  // A rail is a net one of whose pins supplies, takes supply or is ground.
  const rails: BoardRail[] = [];
  for (const net of own.nets) {
    const kinds = net.nodes.map((n) => lookup(own.parts.find((p) => p.id === n.partId)?.moduleId ?? '')?.pins?.find((pin) => pin.id === n.pinId)?.kind);
    const kind = kinds.includes('ground') ? 'ground' : kinds.some((k) => k === 'power_in' || k === 'power_out') ? 'power' : null;
    if (kind) rails.push({ net: net.name, kind, at: testPoints.filter((t) => t.net === net.name).map((t) => t.ref) });
  }
  rails.sort((a, b) => a.kind.localeCompare(b.kind) || a.net.localeCompare(b.net));

  const order: Mount[] = ['smd', 'tht', 'module'];
  return {
    id,
    name,
    folder: `${slug(id)}-${slug(name)}`,
    facts: placed.length ? { width: pcb.width, height: pcb.height, layers: pcbConfiguration(pcb).stackup.copperLayers, placed: placed.length, open: ratsnest(own, lookup).length, traces: pcb.traces.length, vias: pcb.vias.length } : null,
    parts: [...lines.values()].sort((a, b) => order.indexOf(a.mount) - order.indexOf(b.mount) || b.quantity - a.quantity || a.name.localeCompare(b.name)),
    rails,
    testPoints,
    controllers,
  };
}

/** Every board of the robot, and the controllers that sit on none of them: bought boards that are only programmed. */
export function boardPlans(project: Project, lookup: ModuleLookup): { boards: BoardPlan[]; controllers: ProgramItem[] } {
  const programs = programItems(project, lookup);
  const home = new Map(programs.map((p) => [p.partId, boardOfPart(project, p.partId)]));
  const boards = projectBoards(project).map((b) => boardPlan(project, lookup, b.id, b.name, programs.filter((p) => home.get(p.partId) === b.id)));
  return { boards, controllers: programs.filter((p) => !home.get(p.partId)) };
}

/**
 * What to do with a board between soldering it and putting it into the robot, from what the design knows of it:
 * its supplies, its ground and its test points. A checklist to follow with a multimeter — not a test that was run.
 */
export function bringUp(board: BoardPlan): string[] {
  const power = board.rails.filter((r) => r.kind === 'power');
  const ground = board.rails.find((r) => r.kind === 'ground');
  const where = (r: BoardRail) => (r.at.length ? `at ${r.at.join(', ')}` : 'at a pad of it (it has no test point)');
  const steps = ['Look the soldered board over under a good light: no bridge between pads, no joint left dry, every polarised part the right way round.'];
  if (power.length && ground) steps.push(`Before anything is plugged in, with a multimeter on continuity: ${power.map((r) => r.net).join(', ')} must not be joined to ${ground.net}, nor to each other.`);
  const modules = board.parts.filter((p) => p.mount === 'module');
  if (power.length) {
    steps.push(`${modules.length ? 'With the modules still off their headers, power' : 'Power'} the board from a current-limited supply and measure each rail against ${ground?.net ?? 'ground'}: ${power.map((r) => `${r.net} ${where(r)}`).join('; ')}.`);
  }
  if (modules.length) steps.push(`Switch off, seat the modules (${modules.map((m) => `${m.quantity > 1 ? `${m.quantity} × ` : ''}${m.name}`).join(', ')}), power it again and measure the rails once more.`);
  if (board.controllers.length) steps.push(`Program ${board.controllers.map((c) => c.partId).join(', ')} and see that ${board.controllers.length === 1 ? 'it answers' : 'they answer'}, before the board goes into the robot.`);
  return steps;
}
