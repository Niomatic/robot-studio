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
