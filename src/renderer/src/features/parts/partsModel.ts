import { boundsSize, geometryBounds } from '@core/geometry';
import { CATEGORY_LABEL, PROCESS_LABEL, type Bounds, type ManufacturingProcess, type ModuleDef, type Project } from '@core/types';

export interface PartEntry {
  module: ModuleDef;
  quantity: number;
}

export type ProcessFilter = ManufacturingProcess | 'all' | 'unassigned';

/** Every project definition, including designs not placed in the robot yet. */
export function partEntries(project: Project): PartEntry[] {
  const quantities = new Map<string, number>();
  for (const part of project.parts) quantities.set(part.moduleId, (quantities.get(part.moduleId) ?? 0) + 1);
  return project.customModules.map((module) => ({ module, quantity: quantities.get(module.id) ?? 0 }));
}

export function filterParts(entries: PartEntry[], query: string, process: ProcessFilter): PartEntry[] {
  const needle = query.trim().toLowerCase();
  return entries.filter(({ module }) => {
    const made = module.manufacturing;
    if (process === 'unassigned' ? !!made : process !== 'all' && made?.process !== process) return false;
    const words = [module.name, module.id, made?.material, made && PROCESS_LABEL[made.process], CATEGORY_LABEL[module.category]].filter(Boolean).join(' ').toLowerCase();
    return words.includes(needle);
  });
}

const hasSize = (bounds: Bounds): boolean => [...bounds.min, ...bounds.max].every(Number.isFinite) && boundsSize(bounds).every((n) => Number.isFinite(n) && n > 0);

export function partSize(module: ModuleDef): string {
  const measured = module.solid?.derived?.bounds;
  const bounds = measured && hasSize(measured) ? measured : module.geometry.primitives.length ? geometryBounds(module.geometry) : null;
  if (!bounds || !hasSize(bounds)) return 'Size not available';
  return `${boundsSize(bounds).map((n) => Number(n.toFixed(1))).join(' × ')} mm`;
}
