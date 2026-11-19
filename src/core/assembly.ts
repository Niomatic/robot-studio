import type { Assembly, PartInstance, Project } from './types';

/** Read-only questions about the robot → sub-assembly → part hierarchy. */

type Tree = Pick<Project, 'assemblies' | 'parts'>;

/** Direct children of a sub-assembly; `undefined` asks for the robot's top level. */
export function childAssemblies(project: Tree, parentId: string | undefined): Assembly[] {
  return project.assemblies.filter((a) => a.parentId === parentId);
}

/** The sub-assembly itself and everything nested inside it. */
export function subtreeIds(project: Tree, id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const child of childAssemblies(project, out[i])) out.push(child.id);
  return out;
}

/** Parts of a sub-assembly, by default including those of nested sub-assemblies. */
export function partsIn(project: Tree, id: string, deep = true): PartInstance[] {
  const ids = new Set(deep ? subtreeIds(project, id) : [id]);
  return project.parts.filter((p) => p.assemblyId !== undefined && ids.has(p.assemblyId));
}

/** From the top level down to the given sub-assembly — the breadcrumb. */
export function assemblyPath(project: Tree, id: string | null | undefined): Assembly[] {
  const path: Assembly[] = [];
  const seen = new Set<string>();
  for (let cur = project.assemblies.find((a) => a.id === id); cur && !seen.has(cur.id); cur = project.assemblies.find((a) => a.id === cur!.parentId)) {
    seen.add(cur.id);
    path.unshift(cur);
  }
  return path;
}

/** True when the part lives in `assemblyId` or in anything nested inside it (null = whole robot). */
export function isInside(project: Tree, part: PartInstance, assemblyId: string | null): boolean {
  if (assemblyId === null) return true;
  const ids = subtreeIds(project, assemblyId);
  const within = (x: PartInstance | undefined) => x?.assemblyId !== undefined && ids.includes(x.assemblyId);
  // A wire belongs to no sub-assembly: it is inside wherever a part it is tied to is.
  if (part.route) return part.route.some((point) => within(project.parts.find((x) => x.id === point.partId)));
  return within(part);
}

/**
 * The ids of every part inside a sub-assembly (nested ones included; a wire by the parts it is tied to), or null
 * for the whole robot. One pass over the parts: for whoever asks about many of them at once.
 */
export function partIdsInside(project: Tree, assemblyId: string | null): Set<string> | null {
  if (assemblyId === null) return null;
  const ids = new Set(subtreeIds(project, assemblyId));
  const inside = new Set<string>();
  for (const part of project.parts) if (!part.route && part.assemblyId !== undefined && ids.has(part.assemblyId)) inside.add(part.id);
  for (const part of project.parts) if (part.route?.some((point) => inside.has(point.partId))) inside.add(part.id);
  return inside;
}

/** One level of the way from the robot down to a thing: the robot itself, a sub-assembly, or — last — a part. */
export type HierarchyLevel = { kind: 'robot'; name: string } | { kind: 'assembly'; id: string; name: string } | { kind: 'part'; id: string; name: string; wire: boolean; /** The board it is, when it is a circuit board of the project in the robot (brief 181). */ board?: string };

/**
 * The hierarchy a part or a sub-assembly sits in (brief 175): the robot first, then every sub-assembly it is inside,
 * outermost first, and the thing itself last. Empty when the project has no such thing. A wire belongs to no
 * sub-assembly (brief 58): it hangs straight under the robot.
 */
export function hierarchyOf(project: Tree & Pick<Project, 'name'> & Partial<Pick<Project, 'customModules' | 'mates'>>, target: { part: string } | { assembly: string }): HierarchyLevel[] {
  const robot: HierarchyLevel = { kind: 'robot', name: project.name };
  const levels = (id: string | undefined): HierarchyLevel[] => assemblyPath(project, id).map((a) => ({ kind: 'assembly', id: a.id, name: a.name }));
  if ('assembly' in target) return project.assemblies.some((a) => a.id === target.assembly) ? [robot, ...levels(target.assembly)] : [];
  const part = project.parts.find((p) => p.id === target.part);
  if (!part) return [];
  const level = (item: PartInstance): HierarchyLevel => {
    const board = project.customModules?.find((def) => def.id === item.moduleId)?.board?.id;
    return { kind: 'part', id: item.id, name: item.name, wire: !!item.route, ...(board ? { board } : {}) };
  };
  // A component seated on a circuit board sits inside that board (brief 181): the board is a level of its own.
  const seat = project.mates?.find((mate) => mate.b.partId === part.id && mate.a.portId.startsWith('site_'));
  const carrier = seat && project.parts.find((item) => item.id === seat.a.partId);
  const on = carrier && level(carrier);
  return [robot, ...levels(part.route ? undefined : part.assemblyId), ...(on && on.kind === 'part' && on.board ? [on] : []), level(part)];
}
