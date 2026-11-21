import { assemblyPath } from '@core/assembly';
import { boardCarriers } from '@core/boardModule';
import type { ModuleLookup, Project } from '@core/types';

export type AssemblyAvatarItem =
  | { kind: 'assembly'; id: string; name: string; quantity: 1 }
  | { kind: 'part'; id: string; moduleId: string; name: string; quantity: number };

/** One avatar per direct sub-assembly and per design of its directly owned parts. Repeats use the design name. */
export function assemblyAvatarContents(project: Project, lookup: ModuleLookup, carried = boardCarriers(project)): Map<string, AssemblyAvatarItem[]> {
  const byAssembly = new Map(project.assemblies.map(({ id }) => [id, new Map<string, AssemblyAvatarItem>()]));
  for (const { id, name, parentId } of project.assemblies) {
    if (parentId !== undefined) byAssembly.get(parentId)?.set(`assembly:${id}`, { kind: 'assembly', id, name, quantity: 1 });
  }

  const carrierIds = new Set(carried.values());
  const boardScopes = new Map<string, Set<string>>();
  for (const part of project.parts) {
    if (!part.route && carrierIds.has(part.id)) {
      boardScopes.set(part.id, new Set(assemblyPath(project, part.assemblyId).map(({ id }) => id)));
    }
  }

  for (const part of project.parts) {
    if (part.assemblyId === undefined || part.route) continue;
    const board = carried.get(part.id);
    if (board !== undefined && boardScopes.get(board)?.has(part.assemblyId)) continue;
    const items = byAssembly.get(part.assemblyId);
    if (!items) continue;

    const key = `part:${part.moduleId}`;
    const group = items.get(key);
    if (group?.kind === 'part') {
      if (group.quantity === 1) group.name = lookup(part.moduleId)?.name ?? group.name;
      group.quantity += 1;
    } else {
      const name = part.name || lookup(part.moduleId)?.name || part.moduleId;
      items.set(key, { kind: 'part', id: part.id, moduleId: part.moduleId, name, quantity: 1 });
    }
  }
  return new Map([...byAssembly].map(([id, items]) => [id, [...items.values()]]));
}

/** Reserve room for a +N cell within the row's limit of 12 cells. */
export function assemblyAvatarLayout(total: number, width: number, size: number, gap: number) {
  if (total === 0 || width < size) return { visible: 0, overflow: 0 };
  const slots = Math.min(12, Math.floor((width + gap) / (size + gap)));
  if (total <= slots) return { visible: total, overflow: 0 };
  const visible = slots - 1;
  return { visible, overflow: total - visible };
}
