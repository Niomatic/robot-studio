import { childAssemblies, partIdsInside } from '@core/assembly';
import { boardCarriers } from '@core/boardModule';
import { PART_GROUPS } from '@core/groups';
import type { SchematicAvatarIcon } from '@core/schematicAppearance';
import type { Assembly, PartGroup, PartInstance, Project } from '@core/types';

export type TreeRow =
  /** One of the five standard groups: the top level of the outline (brief 52). */
  | { kind: 'group'; group: PartGroup; count: number; open: boolean }
  /** A sub-assembly as far as it holds parts of this group; `partCount` counts those only. */
  | { kind: 'assembly'; depth: number; key: string; assembly: Assembly; partCount: number; open: boolean }
  /** `board`: it is a circuit board of the project as its PCB makes it — one row, which stands for what it carries too (`carries`, brief 189). */
  | { kind: 'part'; depth: number; part: PartInstance; mated: boolean; board?: true; carries?: string[]; hardware?: SchematicAvatarIcon }
  /** All the screws, nuts and standoffs of one level, folded into one line. */
  | { kind: 'fasteners'; depth: number; key: string; ids: string[]; open: boolean };

/** What the tree has to be told about a part: the lookup of modules stays outside. */
export interface PartFacts {
  groupOf(part: PartInstance): PartGroup;
  isFastener(part: PartInstance): boolean;
  /** Whether the part is a circuit board of the project in the robot. */
  isBoard?(part: PartInstance): boolean;
  /** The kind of hardware an electrical part is, for its icon (brief 193); nothing for a part without pins. */
  hardwareOf?(part: PartInstance): SchematicAvatarIcon | null;
}

// A sub-assembly is listed under every group it has parts of, so its fold is kept per group.
export const groupKey = (group: PartGroup): string => `group:${group}`;
export const assemblyKey = (group: PartGroup, assemblyId: string): string => `${group}/${assemblyId}`;
export const fastenerKey = (group: PartGroup, assemblyId: string | undefined): string => `${group}/fasteners:${assemblyId ?? ''}`;

/**
 * The groups that are a plain list of their parts, whatever sub-assembly holds them: the wires (brief 58), the electronics and
 * the covers (brief 194) — a battery, a camera, a cover is looked for by what it is, not by where it is mounted, and a folder
 * "Body" above them says nothing. Structure and motion keep the robot's sub-assemblies: a leg is where its servos are.
 */
export const FLAT_GROUPS: readonly PartGroup[] = ['electronics', 'wiring', 'cover'];

/** Sub-assemblies that hold at least one part, directly or deeper. */
function filledAssemblies(project: Project, parent: Map<string, string | undefined>): Set<string> {
  const filled = new Set<string>();
  for (const part of project.parts) for (let id = part.assemblyId; id && !filled.has(id); id = parent.get(id)) filled.add(id);
  return filled;
}

/**
 * The robot as a flat list of rows, ready to render: the five groups first, and inside an
 * open group what belongs to it — its sub-assemblies (each followed by its contents when
 * open), then its parts, then one line for the fasteners: a robot has hundreds of screws,
 * and they are rarely what one is looking for. Everything starts folded. Electronics, Wires
 * and Covers are plain lists of their parts (FLAT_GROUPS).
 * A sub-assembly with nothing in it yet belongs to no group: it is listed in every one,
 * so it can be found and filled.
 * `root` is a sub-assembly to list alone (the window that edits it, brief 175): what is in it, by the same groups.
 */
export function treeRows(project: Project, open: ReadonlySet<string>, facts: PartFacts, root?: string): TreeRow[] {
  const mated = new Set(project.mates.map((m) => m.b.partId));
  const parent = new Map(project.assemblies.map((a) => [a.id, a.parentId]));
  const filled = filledAssemblies(project, parent);
  const inside = partIdsInside(project, root ?? null);
  // A circuit board and what it carries are one component here (brief 189): what sits on a board is neither listed nor
  // counted — it is the board's, and is changed in the PCB and the schematic. Where its board is not listed, it is.
  const carrier = boardCarriers(project);
  const carries = new Map<string, string[]>();
  for (const [partId, boardId] of carrier) if (!inside || inside.has(boardId)) carries.set(boardId, [...(carries.get(boardId) ?? []), partId]);
  const onBoard = (part: PartInstance) => { const on = carrier.get(part.id); return on !== undefined && carries.has(on); };
  const byGroup = new Map<PartGroup, PartInstance[]>(PART_GROUPS.map((g) => [g, []]));
  for (const part of project.parts) if ((!inside || inside.has(part.id)) && !onBoard(part)) byGroup.get(facts.groupOf(part))!.push(part);

  const rows: TreeRow[] = [];
  for (const group of PART_GROUPS) {
    const parts = byGroup.get(group)!;
    const groupOpen = open.has(groupKey(group));
    rows.push({ kind: 'group', group, count: parts.length, open: groupOpen });
    if (!groupOpen) continue;
    // Its parts at one level, then the fold of its screws and nuts.
    const list = (here: PartInstance[], depth: number, foldKey: string) => {
      const fasteners = here.filter(facts.isFastener);
      for (const part of here) {
        if (facts.isFastener(part)) continue;
        const board = facts.isBoard?.(part) ? { board: true as const, carries: carries.get(part.id) ?? [] } : {};
        const hardware = board.board ? null : facts.hardwareOf?.(part);
        rows.push({ kind: 'part', depth, part, mated: mated.has(part.id), ...board, ...(hardware ? { hardware } : {}) });
      }
      if (fasteners.length) {
        rows.push({ kind: 'fasteners', depth, key: foldKey, ids: fasteners.map((p) => p.id), open: open.has(foldKey) });
        if (open.has(foldKey)) for (const part of fasteners) rows.push({ kind: 'part', depth: depth + 1, part, mated: mated.has(part.id) });
      }
    };
    if (FLAT_GROUPS.includes(group)) {
      list(parts, 1, fastenerKey(group, undefined));
      continue;
    }

    // How many parts of this group each sub-assembly holds, nested ones included.
    const holds = new Map<string, number>();
    for (const part of parts) for (let id = part.assemblyId; id; id = parent.get(id)) holds.set(id, (holds.get(id) ?? 0) + 1);

    const level = (parentId: string | undefined, depth: number) => {
      for (const assembly of childAssemblies(project, parentId)) {
        const count = holds.get(assembly.id) ?? 0;
        // It has parts, but none of this group: it is not part of this group's picture.
        if (!count && filled.has(assembly.id)) continue;
        const key = assemblyKey(group, assembly.id);
        rows.push({ kind: 'assembly', depth, key, assembly, partCount: count, open: open.has(key) });
        if (open.has(key)) level(assembly.id, depth + 1);
      }
      list(parts.filter((p) => p.assemblyId === parentId), depth, fastenerKey(group, parentId));
    };
    level(root, 1);
  }
  return rows;
}

/**
 * What has to be open for a part to be visible: its group, its sub-assemblies there, and the fastener fold if it is one.
 * A part a circuit board carries is shown by its board's row (brief 189).
 */
export function pathToPart(project: Project, part: PartInstance, facts: PartFacts): string[] {
  const on = boardCarriers(project).get(part.id), board = on && project.parts.find((p) => p.id === on);
  if (board) part = board;
  const group = facts.groupOf(part);
  const keys = [groupKey(group)];
  const flat = FLAT_GROUPS.includes(group);
  if (facts.isFastener(part)) keys.push(fastenerKey(group, flat ? undefined : part.assemblyId));
  if (flat) return keys;
  for (let id = part.assemblyId; id; id = project.assemblies.find((a) => a.id === id)?.parentId) keys.push(assemblyKey(group, id));
  return keys;
}

/**
 * What has to be open for a sub-assembly's row to be visible somewhere: the first group
 * it has parts of (Structure for an empty one), and its parents there.
 */
export function pathToAssembly(project: Project, assemblyId: string, facts: PartFacts): string[] {
  const parent = new Map(project.assemblies.map((a) => [a.id, a.parentId]));
  const inside = (part: PartInstance) => {
    for (let id = part.assemblyId; id; id = parent.get(id)) if (id === assemblyId) return true;
    return false;
  };
  const groups = new Set(project.parts.filter(inside).map(facts.groupOf));
  const group = PART_GROUPS.find((g) => groups.has(g)) ?? PART_GROUPS[0];
  const keys = [groupKey(group)];
  for (let id = parent.get(assemblyId); id; id = parent.get(id)) keys.push(assemblyKey(group, id));
  return keys;
}
