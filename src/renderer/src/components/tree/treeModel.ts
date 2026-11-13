import { childAssemblies, partsIn } from '@core/assembly';
import type { Assembly, PartInstance, Project } from '@core/types';

export type TreeRow =
  | { kind: 'assembly'; depth: number; assembly: Assembly; partCount: number; open: boolean }
  | { kind: 'part'; depth: number; part: PartInstance; mated: boolean };

/**
 * The robot as a flat list of rows, ready to render: at every level the sub-assemblies
 * come first (each followed by its contents unless collapsed), then the loose parts.
 */
export function treeRows(project: Project, collapsed: ReadonlySet<string>): TreeRow[] {
  const mated = new Set(project.mates.map((m) => m.b.partId));
  const rows: TreeRow[] = [];
  const level = (parentId: string | undefined, depth: number) => {
    for (const assembly of childAssemblies(project, parentId)) {
      const open = !collapsed.has(assembly.id);
      rows.push({ kind: 'assembly', depth, assembly, partCount: partsIn(project, assembly.id).length, open });
      if (open) level(assembly.id, depth + 1);
    }
    for (const part of project.parts) {
      if (part.assemblyId === parentId) rows.push({ kind: 'part', depth, part, mated: mated.has(part.id) });
    }
  };
  level(undefined, 0);
  return rows;
}
