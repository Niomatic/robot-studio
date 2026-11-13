import { childAssemblies, partsIn } from '@core/assembly';
import type { Assembly, PartInstance, Project } from '@core/types';

export type TreeRow =
  | { kind: 'assembly'; depth: number; assembly: Assembly; partCount: number; open: boolean }
  | { kind: 'part'; depth: number; part: PartInstance; mated: boolean }
  /** All the screws, nuts and standoffs of one level, folded into one line. */
  | { kind: 'fasteners'; depth: number; key: string; ids: string[]; open: boolean };

/** Key of the folded fastener row under a sub-assembly ('' = directly under the robot). */
export const fastenerKey = (assemblyId: string | undefined): string => `fasteners:${assemblyId ?? ''}`;

/**
 * The robot as a flat list of rows, ready to render. Everything starts folded: at every
 * level the sub-assemblies come first (each followed by its contents when open), then
 * the parts, then one line for the fasteners — a robot has hundreds of screws, and
 * they are rarely what one is looking for.
 */
export function treeRows(project: Project, open: ReadonlySet<string>, isFastener: (part: PartInstance) => boolean): TreeRow[] {
  const mated = new Set(project.mates.map((m) => m.b.partId));
  const rows: TreeRow[] = [];
  const level = (parentId: string | undefined, depth: number) => {
    for (const assembly of childAssemblies(project, parentId)) {
      const isOpen = open.has(assembly.id);
      rows.push({ kind: 'assembly', depth, assembly, partCount: partsIn(project, assembly.id).length, open: isOpen });
      if (isOpen) level(assembly.id, depth + 1);
    }
    const here = project.parts.filter((p) => p.assemblyId === parentId);
    const fasteners = here.filter(isFastener);
    for (const part of here) if (!isFastener(part)) rows.push({ kind: 'part', depth, part, mated: mated.has(part.id) });
    if (fasteners.length) {
      const key = fastenerKey(parentId);
      rows.push({ kind: 'fasteners', depth, key, ids: fasteners.map((p) => p.id), open: open.has(key) });
      if (open.has(key)) for (const part of fasteners) rows.push({ kind: 'part', depth: depth + 1, part, mated: mated.has(part.id) });
    }
  };
  level(undefined, 0);
  return rows;
}

/** What has to be open for a part to be visible in the tree: its sub-assemblies, and the fastener fold if it is one. */
export function pathTo(project: Project, part: PartInstance, isFastener: (part: PartInstance) => boolean): string[] {
  const keys: string[] = isFastener(part) ? [fastenerKey(part.assemblyId)] : [];
  for (let id = part.assemblyId; id; id = project.assemblies.find((a) => a.id === id)?.parentId) keys.push(id);
  return keys;
}
