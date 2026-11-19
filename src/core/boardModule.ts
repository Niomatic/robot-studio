import { Quaternion } from 'three';
import { boardById, boardLayout, projectBoards } from './boards';
import { eulerDegFromQuat, quatFromEulerDeg } from './math';
import { attachedParts } from './commands/shared';
import { SEAT_PORT, solveMate } from './mate';
import { padPosition } from './pcb';
import { pcbConfiguration } from './pcbConfiguration';
import { resolvedFootprint } from './pcbFootprint';
import { boardShape } from './pcbOutline';
import type { Feature } from './solid';
import type { Issue, MechPort, ModuleDef, ModuleLookup, PartInstance, Project, Vec2, Vec3 } from './types';

/**
 * A circuit board as it stands in the robot (brief 181): one module made from its PCB — the outline, the
 * thickness of its stack, every drill, a mounting point at each hole and a site where each component sits.
 * Nobody models it by hand and nothing of it is edited in the mechanical design: it is made again from the
 * PCB, and what is placed on the PCB sits on it in 3D where the PCB has it.
 *
 * Its frame: the middle of the board's box is the origin, +X to the right and +Y up as the board is seen
 * from its top (the PCB's +Y is down), z = 0 its bottom face and z = thickness its top face.
 */

/** A PCB's copper, pours, silkscreen and vias are not part of it: only what gives the board its shape and what sits where. */
export interface BoardSite {
  partId: string;
  /** The port of the board module the part sits on. */
  port: MechPort;
  /** How far above the board's face the part's own seat is (its headers, its spacers). */
  gap: number;
  /** How the part is turned in the board's frame, Euler XYZ degrees. */
  turn: Vec3;
}

export interface BoardSpec {
  boardId: string;
  /** The module as `normalizeModule` takes it, without what the kernel measures of its solid. */
  module: Record<string, unknown>;
  /** Names exactly what the module was made from: the same board gives the same source. */
  source: string;
  sites: BoardSite[];
}

const FR4_G_PER_MM3 = 1.85e-3;
/** The colour a board is drawn in, by its solder mask. */
const MASK: Record<string, string> = { green: '#14532d', blue: '#1e3a8a', red: '#7f1d1d', black: '#18181b', purple: '#4c1d95', white: '#e5e7eb', yellow: '#a16207' };

const r3 = (n: number): number => Math.round(n * 1000) / 1000 + 0;
const fnv = (text: string) => { let hash = 0x811c9dc5; for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193); } return (hash >>> 0).toString(16).padStart(8, '0'); };
const word = (text: string) => text.replace(/[^A-Za-z0-9_]/g, '_');

export const boardModuleId = (boardId: string): string => `board.${boardId.toLowerCase().replace(/[^a-z0-9._-]/g, '-')}`;
/** The board a module is, when it is one made from a PCB. */
export const boardOfModule = (def: ModuleDef | undefined): string | undefined => def?.board?.id;
export const holePort = (holeId: string, face: 'top' | 'bottom' | 'screw'): string => `hole_${word(holeId)}_${face}`;
export const sitePort = (partId: string): string => `site_${word(partId)}`;

/** The module a project keeps for one of its boards, and the part that is that board in the robot. */
export const storedBoardModule = (project: Project, boardId: string): ModuleDef | undefined => project.customModules.find((def) => def.board?.id === boardId);
export function boardPart(project: Project, boardId: string): PartInstance | undefined {
  const def = storedBoardModule(project, boardId);
  return def && project.parts.find((part) => part.moduleId === def.id);
}
/** The board a part is in the robot, when it is one. */
export function boardOfRobotPart(project: Project, part: Pick<PartInstance, 'moduleId'>): string | undefined {
  return project.customModules.find((def) => def.id === part.moduleId)?.board?.id;
}

/**
 * What the circuit boards of the robot carry: every part placed on a board's PCB that the board seats — not one
 * something else holds —, mapped to the part that is that board (brief 181). In the Robot place a board and what it
 * carries are one component (brief 189): it is picked, listed, shown and hidden as one, and what sits on it is
 * changed in the PCB and the schematic.
 */
export function boardCarriers(project: Project): Map<string, string> {
  const out = new Map<string, string>();
  if (!project.customModules.some((def) => def.board)) return out;
  const ids = new Set(project.parts.map((part) => part.id));
  for (const board of projectBoards(project)) {
    const part = boardPart(project, board.id);
    if (!part) continue;
    for (const partId of Object.keys(boardLayout(project, board.id).placements)) {
      if (partId !== part.id && ids.has(partId) && !carriedElsewhere(project, part.id, partId)) out.set(partId, part.id);
    }
  }
  return out;
}

/** Board millimetres (top-left origin, +Y down) in the module's frame. */
const inModule = (width: number, height: number, at: Vec2): Vec2 => [r3(at[0] - width / 2), r3(height / 2 - at[1])];

/** The board `boardId` as a module, made from its PCB as it is now. Pure and quick: no kernel. */
export function boardSpec(project: Project, lookup: ModuleLookup, boardId: string): BoardSpec {
  const board = boardById(project, boardId), pcb = boardLayout(project, board.id), config = pcbConfiguration(pcb);
  const { width, height } = pcb, thickness = r3(config.stackup.thickness);
  const local = (at: Vec2) => inModule(width, height, at);
  const through = (diameter: number, at: Vec2): Feature => ({ op: 'hole', diameter, at: [at[0], at[1], thickness + 1], axis: [0, 0, -1], depth: thickness + 2 });

  // ── the substrate: its outline pulled to its thickness, its cutouts taken out
  const shape = boardShape(pcb), outline = pcb.outline;
  const features: Feature[] = [outline?.points
    ? { op: 'extrude', sketch: { type: 'polygon', points: shape.outer.map(local) }, height: thickness }
    : { op: 'extrude', sketch: { type: 'rect', width, height, ...(outline?.corner ? { radius: outline.corner } : {}) }, height: thickness }];
  (outline?.cutouts ?? []).forEach((cut, index) => features.push(cut.kind === 'circle'
    ? through(cut.diameter, local(cut.at))
    : { op: 'extrude', sketch: { type: 'polygon', points: shape.holes[index].map(local) }, height: thickness + 2, offset: -1, mode: 'cut' }));

  // ── its drills: the mounting holes, then every drilled pad and unplated hole of what is placed on it
  const drilled = new Set<string>();
  const drill = (diameter: number, at: Vec2) => {
    const key = `${at[0]},${at[1]},${diameter}`;
    if (!(diameter > 0) || drilled.has(key)) return;
    drilled.add(key);
    features.push(through(diameter, at));
  };
  const ports: MechPort[] = [];
  for (const hole of config.holes) {
    const at = local(hole.at), note = `Ø${hole.diameter} mm mounting hole ${hole.id}`;
    drill(hole.diameter, at);
    ports.push(
      { id: holePort(hole.id, 'bottom'), kind: 'face', position: [at[0], at[1], 0], axis: [0, 0, -1], note: `${note}, underside: what the board stands on` },
      { id: holePort(hole.id, 'top'), kind: 'face', position: [at[0], at[1], thickness], axis: [0, 0, 1], note: `${note}, top: what stands on the board` },
      { id: holePort(hole.id, 'screw'), kind: 'hole', position: [at[0], at[1], thickness], axis: [0, 0, 1], note: `${note}: a screw from above` },
    );
  }
  const sites: BoardSite[] = [];
  const parts = new Map(project.parts.map((part) => [part.id, part]));
  for (const [partId, placement] of Object.entries(pcb.placements)) {
    const part = parts.get(partId), def = part && lookup(part.moduleId);
    if (!part || !def) continue;
    const footprint = resolvedFootprint(def);
    for (const pad of footprint.pads) drill(pad.drill, local(padPosition(placement, pad.at)));
    for (const hole of footprint.holes) drill(hole.diameter, local(padPosition(placement, hole.at)));
    const at = local([placement.x, placement.y]), top = placement.side !== 'bottom';
    const gap = Math.max(0, Number(def.specs.carrier_gap_mm) || 0);
    // Seen from the top the part is turned counter-clockwise; on the bottom it is turned over about the board's Y first.
    const turn = eulerDegFromQuat(quatFromEulerDeg([0, 0, placement.rotation]).multiply(top ? new Quaternion() : quatFromEulerDeg([0, 180, 0])));
    sites.push({ partId, gap, turn, port: { id: sitePort(partId), kind: 'face', position: [at[0], at[1], top ? thickness : 0], axis: [0, 0, top ? 1 : -1], note: `${part.name || def.name} (${partId}) sits here` } });
  }
  ports.push(...sites.map((site) => site.port));

  const color = MASK[config.stackup.solderMaskColor ?? 'green'] ?? MASK.green;
  const module: Record<string, unknown> = {
    id: boardModuleId(board.id),
    name: `${board.name} (PCB)`,
    domain: 'mechanical',
    category: 'custom',
    subcategory: 'Circuit board',
    group: 'electronics',
    description: `Board ${board.id} as its PCB is designed: outline, thickness, drills and where its components sit. It is made from the PCB — change it in the PCB place, not here. Copper and vias are shown there.`,
    tags: ['pcb', 'board', 'generated'],
    specs: { material: 'FR-4', board: board.id, width_mm: width, height_mm: height, thickness_mm: thickness, copper_layers: config.stackup.copperLayers, components: sites.length, mounting_holes: config.holes.length },
    refPrefix: 'P',
    mass_g: Math.round(width * height * thickness * FR4_G_PER_MM3),
    manufacturing: { process: 'pcb', material: 'FR-4', note: `Made by a board house from the fabrication files of board ${board.id} (Build → Make → Circuit boards). This solid is the substrate with its drills, for fit in the robot; it is not the fabrication master.` },
    geometry: { primitives: [{ shape: { type: 'box', size: [width, height, thickness] }, position: [0, 0, r3(thickness / 2)], color }] },
    solid: { features, color },
    ...(ports.length ? { ports } : {}),
  };
  const source = JSON.stringify([module.name, module.specs, features, ports, color, sites.map((site) => [site.partId, site.gap, site.turn, parts.get(site.partId)!.moduleId])]);
  return { boardId: board.id, module, source: `${source.length.toString(16)}-${fnv(source)}`, sites };
}

type Pose = Pick<PartInstance, 'position' | 'rotation'>;

/** Where a part placed on a board stands in the world, the board part being where it is. */
export function sitePose(board: Pose, site: BoardSite, def: ModuleDef): Pose {
  const seat = def.ports?.find((port) => port.id === 'seat') ?? SEAT_PORT;
  const rotation = eulerDegFromQuat(quatFromEulerDeg(board.rotation).multiply(quatFromEulerDeg(site.turn)));
  return solveMate(board, site.port, { position: [0, 0, 0], rotation }, seat, { offset: site.gap });
}

const apart = (a: Pose, b: Pose): boolean => a.position.some((v, i) => Math.abs(v - b.position[i]) > 0.002)
  || quatFromEulerDeg(a.rotation).angleTo(quatFromEulerDeg(b.rotation)) > 0.0005;

/** Whether a part stands where another pose says, to a couple of microns. */
export const samePose = (a: Pose, b: Pose): boolean => !apart(a, b);

/** A component its board does not seat: something other than the board holds it, or the board itself hangs on it. It is left where it is. */
export function carriedElsewhere(project: Project, boardPartId: string, partId: string): boolean {
  const holder = project.mates.find((mate) => mate.b.partId === partId);
  if (holder && !(holder.a.partId === boardPartId && holder.a.portId.startsWith('site_'))) return true;
  return attachedParts(project, partId).includes(boardPartId);
}

/**
 * The boards that are in the robot and no longer as their PCB has them: the module is of an older PCB, its
 * solid was never measured, or something placed on the board does not stand on its site. Quick enough to ask
 * after every change.
 */
export function staleBoards(project: Project, lookup: ModuleLookup): string[] {
  const out: string[] = [];
  for (const board of projectBoards(project)) {
    const def = storedBoardModule(project, board.id), part = def && project.parts.find((item) => item.moduleId === def.id);
    if (!def || !part) continue;
    const spec = boardSpec(project, lookup, board.id);
    const stale = def.board!.source !== spec.source || !def.solid?.derived || spec.sites.some((site) => {
      const child = project.parts.find((item) => item.id === site.partId), childDef = child && lookup(child.moduleId);
      return !!child && !!childDef && !carriedElsewhere(project, part.id, child.id) && apart(child, sitePose(part, site, childDef));
    });
    if (stale) out.push(board.id);
  }
  return out;
}

/** A board with components placed on it that is not in the robot yet: its components stand nowhere in particular in 3D (brief 181). */
export function boardRobotIssues(project: Project): Issue[] {
  return projectBoards(project).flatMap((board): Issue[] => {
    const placed = Object.keys(boardLayout(project, board.id).placements).length;
    if (!placed || boardPart(project, board.id)) return [];
    return [{ severity: 'info', code: 'board.not_in_robot', boardId: board.id, message: `Board ${board.name} (${board.id}) has ${placed} ${placed === 1 ? 'component' : 'components'} placed on its PCB but is not in the robot. Add → Circuit board puts it there as its PCB makes it (place_board_in_robot; "replace" for a board that was modelled by hand).` }];
  });
}

/** The boards of a project as the robot has them: which part each is, and whether it is as its PCB is. */
export function robotBoards(project: Project, lookup: ModuleLookup): { boardId: string; name: string; partId: string | null; inSync: boolean; components: number }[] {
  const stale = new Set(staleBoards(project, lookup));
  return projectBoards(project).map((board) => ({
    boardId: board.id, name: board.name, partId: boardPart(project, board.id)?.id ?? null, inSync: !stale.has(board.id),
    components: Object.keys(boardLayout(project, board.id).placements).length,
  }));
}
