import { partsIn } from '@core/assembly';
import { boardCarriers } from '@core/boardModule';
import type { Assembly, Project } from '@core/types';

export interface AssemblyBranch {
  assembly: Assembly;
  children: AssemblyBranch[];
  childCount: number;
  matches: boolean;
}

/** Keep the ancestors of search results so every result appears in its branch. */
export function assemblyTree(assemblies: Assembly[], query: string) {
  const children = new Map<string | undefined, Assembly[]>();
  const known = new Set(assemblies.map((assembly) => assembly.id));
  for (const assembly of assemblies) {
    const parent = assembly.parentId && known.has(assembly.parentId) ? assembly.parentId : undefined;
    const siblings = children.get(parent);
    if (siblings) siblings.push(assembly);
    else children.set(parent, [assembly]);
  }

  const text = query.trim().toLowerCase();
  const matching: Assembly[] = [];
  const visible = new Map<string, Assembly>();
  const walk = (parent: string | undefined, path: string): AssemblyBranch[] =>
    (children.get(parent) ?? []).flatMap((assembly) => {
      const name = path ? `${path} › ${assembly.name}` : assembly.name;
      const matches = [name, assembly.id, assembly.description ?? ''].some((value) => value.toLowerCase().includes(text));
      if (matches) matching.push(assembly);
      const branches = walk(assembly.id, name);
      if (!matches && !branches.length) return [];
      visible.set(assembly.id, assembly);
      return [{ assembly, children: branches, childCount: children.get(assembly.id)?.length ?? 0, matches }];
    });
  return { branches: walk(undefined, ''), matching, visible };
}

export function assemblyContents(project: Project, id: string, carried = boardCarriers(project)) {
  const inside = partsIn(project, id).filter((part) => !part.route);
  const ids = new Set(inside.map((part) => part.id));
  const parts = inside.filter((part) => {
    const board = carried.get(part.id);
    return board === undefined || !ids.has(board);
  });
  for (const [part, board] of carried) if (ids.has(board)) ids.add(part);
  return { parts, previewIds: [...ids] };
}
